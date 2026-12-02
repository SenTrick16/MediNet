import test from 'node:test';
import assert from 'node:assert';
import {
  NoblePQCProvider,
  HybridEncryptionService,
  SignatureService,
  KeyProtectionService
} from '../src/index.js';

test('PQC Engine - Key Generation and Basic Cryptography', async (t) => {
  const pqc = new NoblePQCProvider();

  await t.test('generates valid ML-KEM-768 key pairs', () => {
    const keys = pqc.generateKEMKeyPair();
    assert.ok(keys.publicKey instanceof Uint8Array);
    assert.ok(keys.privateKey instanceof Uint8Array);
    assert.strictEqual(keys.publicKey.length, 1184); // ML-KEM-768 public key size
    assert.strictEqual(keys.privateKey.length, 2400); // ML-KEM-768 secret key size
  });

  await t.test('generates valid ML-DSA-65 key pairs', () => {
    const keys = pqc.generateSignatureKeyPair();
    assert.ok(keys.publicKey instanceof Uint8Array);
    assert.ok(keys.privateKey instanceof Uint8Array);
    assert.strictEqual(keys.publicKey.length, 1952); // ML-DSA-65 public key size
    assert.strictEqual(keys.privateKey.length, 4032); // ML-DSA-65 secret key size
  });
});

test('Hybrid Encryption Service - HKDF-SHA-256 and AES-256-GCM', async (t) => {
  const pqc = new NoblePQCProvider();
  const encService = new HybridEncryptionService(pqc);

  const recipientKeys = pqc.generateKEMKeyPair();
  const testKeyId = 'kem-key-test-uuid-001';
  const plaintext = 'Sensitive patient medical history: allergic to penicillin.';

  let encryptedPayload: any;

  await t.test('encrypts plaintext with HKDF context binding and attaches keyId', async () => {
    encryptedPayload = await encService.encrypt(plaintext, recipientKeys.publicKey, testKeyId);

    assert.strictEqual(encryptedPayload.algorithm, 'ML-KEM-768+HKDF-SHA256+AES-256-GCM');
    assert.strictEqual(encryptedPayload.keyId, testKeyId);
    assert.ok(encryptedPayload.kemCiphertextBase64);
    assert.ok(encryptedPayload.nonceBase64);
    assert.ok(encryptedPayload.authTagBase64);
    assert.ok(encryptedPayload.ciphertextBase64);
  });

  await t.test('decrypts correctly with the corresponding private key', async () => {
    const decrypted = await encService.decrypt(encryptedPayload, recipientKeys.privateKey);
    assert.strictEqual(decrypted, plaintext);
  });

  await t.test('fails to decrypt with a wrong recipient private key', async () => {
    const wrongKeys = pqc.generateKEMKeyPair();
    await assert.rejects(
      async () => {
        await encService.decrypt(encryptedPayload, wrongKeys.privateKey);
      },
      /Hybrid decryption failed/i
    );
  });

  await t.test('fails when ciphertext is tampered with', async () => {
    const tampered = { ...encryptedPayload };
    const rawCiphertext = Buffer.from(tampered.ciphertextBase64, 'base64');
    rawCiphertext[0] ^= 0xff; // flip byte
    tampered.ciphertextBase64 = rawCiphertext.toString('base64');

    await assert.rejects(
      async () => {
        await encService.decrypt(tampered, recipientKeys.privateKey);
      },
      /Hybrid decryption failed/i
    );
  });

  await t.test('fails when authentication tag is tampered with', async () => {
    const tampered = { ...encryptedPayload };
    const rawTag = Buffer.from(tampered.authTagBase64, 'base64');
    rawTag[0] ^= 0xff;
    tampered.authTagBase64 = rawTag.toString('base64');

    await assert.rejects(
      async () => {
        await encService.decrypt(tampered, recipientKeys.privateKey);
      },
      /Hybrid decryption failed/i
    );
  });

  await t.test('fails when KEM ciphertext is tampered with', async () => {
    const tampered = { ...encryptedPayload };
    const rawKem = Buffer.from(tampered.kemCiphertextBase64, 'base64');
    rawKem[0] ^= 0xff;
    tampered.kemCiphertextBase64 = rawKem.toString('base64');

    await assert.rejects(
      async () => {
        await encService.decrypt(tampered, recipientKeys.privateKey);
      },
      /Hybrid decryption failed/i
    );
  });
});

test('Signature Service - ML-DSA-65 Document Signing & Verification', async (t) => {
  const pqc = new NoblePQCProvider();
  const sigService = new SignatureService(pqc);

  const signerKeys = pqc.generateSignatureKeyPair();
  const documentBytes = Buffer.from('PDF_DOCUMENT_CONTENT_SAMPLE_FOR_TESTING', 'utf8');

  let signatureInfo: any;

  await t.test('signs document bytes and produces verifiable signature', async () => {
    signatureInfo = await sigService.signDocument(documentBytes, signerKeys.privateKey);
    assert.strictEqual(signatureInfo.algorithm, 'ML-DSA-65+SHA256');
    assert.ok(signatureInfo.documentHash);
    assert.ok(signatureInfo.signatureBase64);

    const isValid = await sigService.verifyDocument(
      documentBytes,
      signatureInfo.signatureBase64,
      signerKeys.publicKey
    );
    assert.strictEqual(isValid, true);
  });

  await t.test('rejects tampered document bytes', async () => {
    const tamperedBytes = Buffer.from('PDF_DOCUMENT_CONTENT_SAMPLE_FOR_TESTING_TAMPERED', 'utf8');
    const isValid = await sigService.verifyDocument(
      tamperedBytes,
      signatureInfo.signatureBase64,
      signerKeys.publicKey
    );
    assert.strictEqual(isValid, false);
  });

  await t.test('rejects verification with wrong public key', async () => {
    const anotherSigner = pqc.generateSignatureKeyPair();
    const isValid = await sigService.verifyDocument(
      documentBytes,
      signatureInfo.signatureBase64,
      anotherSigner.publicKey
    );
    assert.strictEqual(isValid, false);
  });
});

test('Key Protection Service - Private Key Envelope Encryption', async (t) => {
  const keyProtection = new KeyProtectionService('custom-test-kek-at-least-32-characters-long!');
  const rawKeyBase64 = Buffer.from('raw-secret-private-key-bytes-1234567890').toString('base64');

  let wrapped: string;

  await t.test('wraps raw private key with AES-256-GCM envelope', () => {
    wrapped = keyProtection.wrapPrivateKey(rawKeyBase64);
    assert.ok(wrapped.startsWith('enc:v1:'));
    assert.ok(keyProtection.isWrapped(wrapped));
  });

  await t.test('unwraps wrapped private key back to exact original base64', () => {
    const unwrapped = keyProtection.unwrapPrivateKey(wrapped);
    assert.strictEqual(unwrapped, rawKeyBase64);
  });

  await t.test('transparently passes through legacy unencrypted keys', () => {
    const legacyKey = 'legacyUnencryptedBase64KeyString==';
    assert.strictEqual(keyProtection.isWrapped(legacyKey), false);
    assert.strictEqual(keyProtection.unwrapPrivateKey(legacyKey), legacyKey);
  });

  await t.test('fails to unwrap tampered wrapped key', () => {
    const parts = wrapped.split(':');
    parts[parts.length - 1] = Buffer.from('corrupted_ciphertext').toString('base64');
    const corruptedWrapped = parts.join(':');

    assert.throws(() => {
      keyProtection.unwrapPrivateKey(corruptedWrapped);
    });
  });
});
