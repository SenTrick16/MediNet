const fs = require('fs');

function fixPatient() {
  const file = 'apps/web/src/app/dashboard/patient/page.tsx';
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/\\Bearer \\\\/g, '`Bearer ${token}`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\\/download\\/g, '`http://localhost:4000/api/reports/${report.id}/download`');
  content = content.replace(/\\Medical_Report_\\\.pdf\\/g, '`Medical_Report_${report.id.substring(0,8)}.pdf`');
  fs.writeFileSync(file, content);
}

function fixDoctor() {
  const file = 'apps/web/src/app/dashboard/doctor/page.tsx';
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/\\Bearer \\\\/g, '`Bearer ${token}`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/doctors\/me\/appointments\\\/status\\/g, '`http://localhost:4000/api/doctors/me/appointments/${id}/status`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\/g, '`http://localhost:4000/api/reports/${selectedAppt.report.id}`');
  content = content.replace(/`http:\/\/localhost:4000\/api\/reports\/\$\{selectedAppt\.report\.id\}`\/draft/g, '`http://localhost:4000/api/reports/draft`');
  content = content.replace(/`http:\/\/localhost:4000\/api\/reports\/\$\{selectedAppt\.report\.id\}`\/\$\{draft\.id\}/g, '`http://localhost:4000/api/reports/${draft.id}`');
  
  // Actually, there's likely malformed strings for draft.id, let's just do an exact match:
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\\/\$\{draft\.id\}/g, '`http://localhost:4000/api/reports/${draft.id}`');

  fs.writeFileSync(file, content);
}

function fixAdmin() {
  const file = 'apps/web/src/app/dashboard/admin/page.tsx';
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/\\Bearer \\\\/g, '`Bearer ${token}`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\\/sign\\/g, '`http://localhost:4000/api/reports/${id}/sign`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\\/correction\\/g, '`http://localhost:4000/api/reports/${selectedReportId}/correction`');
  content = content.replace(/\\http:\/\/localhost:4000\/api\/reports\\\/tamper\\/g, '`http://localhost:4000/api/reports/${id}/tamper`');
  fs.writeFileSync(file, content);
}

fixPatient();
fixDoctor();
fixAdmin();
console.log('Fixed');
