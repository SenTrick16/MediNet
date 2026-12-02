import { randomBytes, createCipheriv, createDecipheriv, hkdfSync } from 'crypto';
export class KeyProtectionService {
    masterKek;
    HKDF_INFO = Buffer.from('HMS-PRIVATE-KEY-KEK-v1', 'utf8');
    constructor(customKek) {
        const envKek = customKek || process.env.PQC_MASTER_KEK || process.env.MASTER_KEY_ENCRYPTION_KEY;
        if (process.env.NODE_ENV === 'production' && (!envKek || envKek.length < 32)) {
            throw new Error('CRITICAL SECURITY CONFIGURATION ERROR: PQC_MASTER_KEK environment variable must be set to at least 32 characters in production.');
        }
        if (!envKek) {
            // Predictable development key with explicit warning
            this.masterKek = Buffer.from('dev-hospital-master-kek-32bytes-long-key!!', 'utf8');
        }
        else {
            this.masterKek = Buffer.from(envKek, 'utf8');
        }
    }
    /**
     * Wraps a raw base64-encoded private key using AES-256-GCM envelope encryption.
     * Format: enc:v1:<saltBase64>:<ivBase64>:<tagBase64>:<ciphertextBase64>
     */
    wrapPrivateKey(rawPrivateKeyBase64) {
        const salt = randomBytes(16);
        const iv = randomBytes(12);
        // Derive 256-bit wrapping key via HKDF-SHA-256
        const wrappingKey = Buffer.from(hkdfSync('sha256', this.masterKek, salt, this.HKDF_INFO, 32));
        const cipher = createCipheriv('aes-256-gcm', wrappingKey, iv);
        let ciphertext = cipher.update(rawPrivateKeyBase64, 'utf8');
        ciphertext = Buffer.concat([ciphertext, cipher.final()]);
        const authTag = cipher.getAuthTag();
        return `enc:v1:${salt.toString('base64')}:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
    }
    /**
     * Unwraps an encrypted private key.
     * If the input is legacy unencrypted base64, returns it as-is for backward compatibility.
     */
    unwrapPrivateKey(wrappedOrRawPrivateKey) {
        if (!wrappedOrRawPrivateKey) {
            throw new Error('Private key data is empty');
        }
        if (!wrappedOrRawPrivateKey.startsWith('enc:v1:')) {
            // Legacy unencrypted base64 private key
            return wrappedOrRawPrivateKey;
        }
        const parts = wrappedOrRawPrivateKey.split(':');
        if (parts.length !== 6) {
            throw new Error('Invalid wrapped private key format');
        }
        const salt = Buffer.from(parts[2], 'base64');
        const iv = Buffer.from(parts[3], 'base64');
        const authTag = Buffer.from(parts[4], 'base64');
        const ciphertext = Buffer.from(parts[5], 'base64');
        const wrappingKey = Buffer.from(hkdfSync('sha256', this.masterKek, salt, this.HKDF_INFO, 32));
        const decipher = createDecipheriv('aes-256-gcm', wrappingKey, iv);
        decipher.setAuthTag(authTag);
        let plaintext = decipher.update(ciphertext);
        plaintext = Buffer.concat([plaintext, decipher.final()]);
        return plaintext.toString('utf8');
    }
    isWrapped(keyString) {
        return keyString.startsWith('enc:v1:');
    }
}
