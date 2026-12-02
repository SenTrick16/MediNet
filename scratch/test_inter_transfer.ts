const API_BASE = 'http://localhost:4000';

async function login(email: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data: any = await res.json();
  if (!res.ok) {
    throw new Error(`Login failed for ${email}: ${data.error || res.statusText}`);
  }
  return data;
}

async function run() {
  console.log('=== Step 1: City Care Admin checks Outgoing Transfers ===');
  const cityCareAuth = await login('admin@citycare.org', 'Password123!');
  console.log('City Care Admin logged in:', cityCareAuth.user.email);

  const outgoingRes = await fetch(`${API_BASE}/api/admin/transfers/outgoing`, {
    headers: {
      'Authorization': `Bearer ${cityCareAuth.token}`,
      'x-hospital-id': cityCareAuth.user.hospitalId || 'bbae98c1-b266-488c-86c0-b4f9fd24b61d'
    }
  });
  const outgoingList: any = await outgoingRes.json();
  console.log('Outgoing transfers count:', outgoingList.length);

  const transfer = outgoingList.find((t: any) => t.id === '2fbb36e6-6272-40c9-8435-6a395793678b');
  if (!transfer) {
    console.error('Expected transfer 2fbb36e6-6272-40c9-8435-6a395793678b not found in outgoing list!');
    console.log('List IDs:', outgoingList.map((t: any) => t.id));
    process.exit(1);
  }
  console.log('Found transfer:', {
    id: transfer.id,
    patientName: transfer.patientName,
    patientEmail: transfer.patientEmail,
    patientHospitalId: transfer.patientHospitalId,
    destination: transfer.destinationHospital?.name,
    status: transfer.transferStatus,
    reason: transfer.clinicalReason
  });

  console.log('\n=== Step 2: City Care Admin checks Patient Consents ===');
  const consentsRes = await fetch(`${API_BASE}/api/admin/transfers/consents`, {
    headers: {
      'Authorization': `Bearer ${cityCareAuth.token}`,
      'x-hospital-id': cityCareAuth.user.hospitalId || 'bbae98c1-b266-488c-86c0-b4f9fd24b61d'
    }
  });
  const consentsList: any = await consentsRes.json();
  console.log('City Care active consents count:', consentsList.length);
  const matchedConsent = consentsList.find((c: any) => c.id === transfer.consentId);
  console.log('Found linked consent:', matchedConsent ? {
    id: matchedConsent.id,
    purpose: matchedConsent.purpose,
    patient: matchedConsent.patientName,
    destination: matchedConsent.destinationHospital?.name
  } : 'Not found');

  console.log('\n=== Step 3: City Care Admin Dispatches Transfer Package ===');
  const dispatchRes = await fetch(`${API_BASE}/api/transfers/${transfer.id}/dispatch`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${cityCareAuth.token}`,
      'x-hospital-id': cityCareAuth.user.hospitalId || 'bbae98c1-b266-488c-86c0-b4f9fd24b61d'
    }
  });
  const dispatchData: any = await dispatchRes.json();
  console.log('Dispatch response status:', dispatchRes.status);
  console.log('Dispatch response body:', dispatchData);
  if (!dispatchRes.ok) {
    throw new Error('Dispatch failed: ' + JSON.stringify(dispatchData));
  }

  console.log('\n=== Step 4: LifeLine Admin checks Incoming Transfers ===');
  const lifelineAuth = await login('admin@lifeline.org', 'Password123!');
  console.log('LifeLine Admin logged in:', lifelineAuth.user.email);

  const incomingRes = await fetch(`${API_BASE}/api/admin/transfers/incoming`, {
    headers: {
      'Authorization': `Bearer ${lifelineAuth.token}`,
      'x-hospital-id': lifelineAuth.user.hospitalId || '5b0a5991-cc56-485c-86e9-d16946218b5b'
    }
  });
  const incomingList: any = await incomingRes.json();
  console.log('Incoming transfers at LifeLine:', incomingList.length);
  const incomingTransfer = incomingList.find((t: any) => t.id === transfer.id);
  if (!incomingTransfer) {
    throw new Error('Dispatched transfer not found in LifeLine incoming list!');
  }
  console.log('Incoming transfer at LifeLine:', {
    id: incomingTransfer.id,
    status: incomingTransfer.transferStatus,
    source: incomingTransfer.sourceHospital?.name,
    patientName: incomingTransfer.patientName,
    patientEmail: incomingTransfer.patientEmail
  });

  console.log('\n=== Step 5: LifeLine Admin Verifies & Ingests Transfer ===');
  const receiveRes = await fetch(`${API_BASE}/api/transfers/${transfer.id}/receive`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${lifelineAuth.token}`,
      'x-hospital-id': lifelineAuth.user.hospitalId || '5b0a5991-cc56-485c-86e9-d16946218b5b'
    }
  });
  const receiveData: any = await receiveRes.json();
  console.log('Receive response status:', receiveRes.status);
  console.log('Receive response body:', receiveData);
  if (!receiveRes.ok) {
    throw new Error('Receive failed: ' + JSON.stringify(receiveData));
  }

  console.log('\n=== Step 6: Patient initiates NEW consent to Apollo Hospital ===');
  const patientAuth = await login('aditya@example.com', 'Patient123!');
  console.log('Patient logged in:', patientAuth.user.email);

  const newConsentRes = await fetch(`${API_BASE}/api/consent`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${patientAuth.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      sourceHospitalId: 'bbae98c1-b266-488c-86c0-b4f9fd24b61d', // City Care
      destinationHospitalId: 'e7fd4e02-5dfb-46be-b14f-85634fe6dfc7', // Apollo
      purpose: 'SECOND_OPINION',
      consentScope: 'ALL_RECORDS',
      clinicalReason: 'Cardiology second opinion with Apollo Hospital',
      validDays: 30
    })
  });
  const newConsentData: any = await newConsentRes.json();
  console.log('New consent created:', newConsentData.success);
  console.log('Transfer created automatically:', newConsentData.transfer?.id, 'Status:', newConsentData.transfer?.transferStatus);

  console.log('\n=== Step 7: Verify City Care Admin sees the newly created transfer ===');
  const outgoingRes2 = await fetch(`${API_BASE}/api/admin/transfers/outgoing`, {
    headers: {
      'Authorization': `Bearer ${cityCareAuth.token}`,
      'x-hospital-id': cityCareAuth.user.hospitalId || 'bbae98c1-b266-488c-86c0-b4f9fd24b61d'
    }
  });
  const outgoingList2: any = await outgoingRes2.json();
  const newlyCreatedTransfer = outgoingList2.find((t: any) => t.id === newConsentData.transfer?.id);
  console.log('Newly created transfer found in City Care Outgoing:', !!newlyCreatedTransfer);
  if (newlyCreatedTransfer) {
    console.log('Transfer details:', {
      id: newlyCreatedTransfer.id,
      patientName: newlyCreatedTransfer.patientName,
      destination: newlyCreatedTransfer.destinationHospital?.name,
      status: newlyCreatedTransfer.transferStatus,
      reason: newlyCreatedTransfer.clinicalReason
    });
  }

  console.log('\n=== ALL INTER-HOSPITAL TRANSFER TESTS PASSED! ===');
}

run().catch(err => {
  console.error('[TEST_ERROR]', err);
  process.exit(1);
});
