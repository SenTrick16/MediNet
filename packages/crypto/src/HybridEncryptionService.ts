import { randomBytes, createCipheriv, createDecipheriv, hkdfSync } from 'crypto';
import { PQCProvider } from './PQCProvider.js';

export interface EncryptedPayload {
  algorithm: string;
  keyId?: string;              // Key ID used for encryption to enable rotation
  kemCiphertextBase64: string; // The wrapped symmetric key
  nonceBase64: string;         // AES GCM IV
  authTagBase64: string;       // AES GCM Auth Tag
  ciphertextBase64: string;    // Actual encrypted data
}

export class HybridEncryptionService {
  private readonly HKDF_INFO = Buffer.from('HMS-ML-KEM-768-AES-256-GCM', 'utf8');

  constructor(private pqcProvider: PQCProvider) {}

  /**
   * Encrypts plaintext string using a fresh symmetric key encapsulated for the given recipient public key.
   * Derives a 256-bit AES key using HKDF-SHA-256 with domain separation context.
   */
  async encrypt(plaintext: string, recipientPublicKey: Uint8Array, keyId?: string): Promise<EncryptedPayload> {
    // 1. Generate shared secret and KEM Ciphertext via ML-KEM
    const { sharedSecret, ciphertext: kemCiphertext } = await this.pqcProvider.encapsulate(recipientPublicKey);

    // 2. Derive 256-bit AES DEK using HKDF-SHA-256 with domain context binding
    const dek = Buffer.from(hkdfSync('sha256', Buffer.from(sharedSecret), Buffer.alloc(0), this.HKDF_INFO, 32));

    // 3. Encrypt plaintext using AES-256-GCM
    const iv = randomBytes(12); // Recommended 96-bit nonce for GCM
    const cipher = createCipheriv('aes-256-gcm', dek, iv);

    let ciphertext = cipher.update(plaintext, 'utf8');
    ciphertext = Buffer.concat([ciphertext, cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
      algorithm: 'ML-KEM-768+HKDF-SHA256+AES-256-GCM',
      keyId,
      kemCiphertextBase64: Buffer.from(kemCiphertext).toString('base64'),
      nonceBase64: iv.toString('base64'),
      authTagBase64: authTag.toString('base64'),
      ciphertextBase64: ciphertext.toString('base64'),
    };
  }

  /**
   * Decrypts a payload using the recipient's private key.
   * Supports both HKDF-SHA256 derived keys and legacy direct-slice keys for backward compatibility.
   */
  async decrypt(payload: EncryptedPayload, recipientPrivateKey: Uint8Array): Promise<string> {
    if (
      payload.algorithm !== 'ML-KEM-768+HKDF-SHA256+AES-256-GCM' &&
      payload.algorithm !== 'ML-KEM-768+AES-256-GCM'
    ) {
      throw new Error(`Unsupported hybrid encryption algorithm: ${payload.algorithm}`);
    }

    try {
      // 1. Decapsulate to recover the shared secret
      const kemCiphertext = Buffer.from(payload.kemCiphertextBase64, 'base64');
      const sharedSecret = await this.pqcProvider.decapsulate(recipientPrivateKey, kemCiphertext);

      // 2. Derive DEK depending on algorithm version
      let dek: Buffer;
      if (payload.algorithm === 'ML-KEM-768+HKDF-SHA256+AES-256-GCM') {
        dek = Buffer.from(hkdfSync('sha256', Buffer.from(sharedSecret), Buffer.alloc(0), this.HKDF_INFO, 32));
      } else {
        // Legacy fallback
        dek = Buffer.from(sharedSecret.slice(0, 32));
      }

      // 3. Decrypt ciphertext using AES-256-GCM
      const iv = Buffer.from(payload.nonceBase64, 'base64');
      const authTag = Buffer.from(payload.authTagBase64, 'base64');
      const ciphertext = Buffer.from(payload.ciphertextBase64, 'base64');

      const decipher = createDecipheriv('aes-256-gcm', dek, iv);
      decipher.setAuthTag(authTag);

      let plaintext = decipher.update(ciphertext);
      plaintext = Buffer.concat([plaintext, decipher.final()]);

      return plaintext.toString('utf8');
    } catch (err: any) {
      throw new Error(`Hybrid decryption failed: ${err.message || 'Authentication tag mismatch or wrong key'}`);
    }
  }
}
