async function testLiveFlow() {
  console.log('--- TESTING FULL LIVE PIPELINE AT APOLLO HOSPITAL ---');

  // 1. Login as Apollo Patient
  const patientLoginRes = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'aditya@example.com', password: 'Password123!' })
  });
  const patientData = await patientLoginRes.json();
  const patientToken = patientData.token;
  console.log('Patient login success:', !!patientToken);

  // 2. Login as Dr. Karan Kapoor (Apollo Hospital Doctor)
  const docLoginRes = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'dr.karan@apollo.org', password: 'Password123!' })
  });
  const docData = await docLoginRes.json();
  const docToken = docData.token;
  console.log('Doctor login success:', !!docToken);

  // 3. Login as Apollo Hospital Admin
  const adminLoginRes = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@apollo.org', password: 'Password123!' })
  });
  const adminData = await adminLoginRes.json();
  const adminToken = adminData.token;
  console.log('Admin login success:', !!adminToken);

  // 4. Book appointment with Dr. Karan Kapoor
  // Next week date
  const scheduledAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  scheduledAt.setHours(11, 0, 0, 0);

  const bookRes = await fetch('http://localhost:4000/api/patients/me/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${patientToken}`
    },
    body: JSON.stringify({
      doctorId: docData.user.doctorProfile.id,
      scheduledAt: scheduledAt.toISOString(),
      reasonForVisit: 'Severe Migraine and Tension Headache Consultation'
    })
  });
  const bookData = await bookRes.json();
  console.log('Appointment booked ID:', bookData.id, 'Hospital:', bookData.hospital?.name);

  // 5. Doctor creates report draft
  const draftRes = await fetch('http://localhost:4000/api/reports/draft', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${docToken}`
    },
    body: JSON.stringify({ appointmentId: bookData.id })
  });
  const draftData = await draftRes.json();
  console.log('Report draft created ID:', draftData.id);

  // 6. Doctor fills clinical diagnosis and submits for review
  const submitRes = await fetch(`http://localhost:4000/api/reports/${draftData.id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${docToken}`
    },
    body: JSON.stringify({
      symptoms: 'Recurrent unilateral throbbing headache with photophobia',
      primaryDiagnosis: 'Chronic Migraine with Aura',
      treatment: 'Zolmitriptan 2.5mg PRN, Propranolol 40mg daily',
      notes: 'Follow-up MRI advised if symptoms intensify',
      submit: true
    })
  });
  const submitData = await submitRes.json();
  console.log('Report submitted for review, status:', submitData.status);

  // 7. Admin approves & signs the report
  const signRes = await fetch(`http://localhost:4000/api/reports/${draftData.id}/sign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${adminToken}`
    }
  });
  const signData = await signRes.json();
  console.log('Admin signed report, status:', signData.status, 'documentHash:', signData.documentHash);

  // 8. Patient downloads the report PDF
  const downloadRes = await fetch(`http://localhost:4000/api/reports/${draftData.id}/download`, {
    headers: { 'Authorization': `Bearer ${patientToken}` }
  });
  const downloadData = await downloadRes.json();
  console.log('Patient downloaded PDF base64 length:', downloadData.documentBase64?.length);

  // 9. Verify the downloaded PDF via verify endpoint
  const verifyRes = await fetch(`http://localhost:4000/api/reports/${draftData.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentBase64: downloadData.documentBase64 })
  });
  const verifyData = await verifyRes.json();
  console.log('Verification result:', {
    valid: verifyData.valid,
    status: verifyData.status,
    hospitalName: verifyData.hospitalName,
    algorithm: verifyData.algorithm
  });

  if (!verifyData.valid || verifyData.hospitalName !== 'Apollo Hospital') {
    throw new Error('FAILED: Downloaded report did not verify as Apollo Hospital!');
  }

  console.log('\n>>> LIVE END-TO-END PIPELINE VERIFIED 100% APOLLO HOSPITAL BRANDING! <<<');
}

testLiveFlow().catch(console.error);
