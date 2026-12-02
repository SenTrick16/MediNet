import { PrismaClient } from '@hms/database';
const prisma = new PrismaClient();

async function run() {
  const users = await prisma.user.findMany({
    include: {
      adminProfile: { include: { hospital: true } },
      doctorProfile: { include: { hospital: true, department: true } },
      patientProfile: {
        include: {
          hospitalProfiles: { include: { hospital: true } }
        }
      }
    },
    orderBy: [{ role: 'asc' }, { email: 'asc' }]
  });

  const superAdmins: any[] = [];
  const hospitalAdmins: any[] = [];
  const doctors: any[] = [];
  const patients: any[] = [];

  for (const u of users) {
    if (u.role === 'SUPER_ADMIN' || u.adminProfile?.isSuperAdmin) {
      superAdmins.push({
        email: u.email,
        name: `${u.adminProfile?.firstName || ''} ${u.adminProfile?.lastName || ''}`.trim() || 'Central Super Admin'
      });
    } else if (u.role === 'HOSPITAL_ADMIN' || u.role === 'ADMIN') {
      hospitalAdmins.push({
        email: u.email,
        name: `${u.adminProfile?.firstName || ''} ${u.adminProfile?.lastName || ''}`.trim() || 'Hospital Admin',
        hospital: u.adminProfile?.hospital?.name || 'City Care Hospital'
      });
    } else if (u.role === 'DOCTOR') {
      doctors.push({
        email: u.email,
        name: `Dr. ${u.doctorProfile?.firstName || ''} ${u.doctorProfile?.lastName || ''}`.trim(),
        specialization: u.doctorProfile?.specialization || 'General Practice',
        hospital: u.doctorProfile?.hospital?.name || 'Network Hospital',
        department: u.doctorProfile?.department?.name || 'General Medicine'
      });
    } else if (u.role === 'PATIENT') {
      let patientName = u.email.split('@')[0];
      if (u.patientProfile?.encryptedFullName) {
        try {
          if (u.patientProfile.encryptedFullName.startsWith('{')) {
            const p = JSON.parse(u.patientProfile.encryptedFullName);
            patientName = p.plaintext || patientName;
          } else {
            patientName = Buffer.from(u.patientProfile.encryptedFullName, 'base64').toString('utf8');
          }
        } catch {}
      }
      patients.push({
        email: u.email,
        name: patientName,
        hospitals: u.patientProfile?.hospitalProfiles?.map(h => `${h.hospital.name} [ID: ${h.hospitalPatientId}]`).join(' | ') || 'None'
      });
    }
  }

  console.log(JSON.stringify({ superAdmins, hospitalAdmins, doctors, patients }, null, 2));
}

run().catch(console.error);
