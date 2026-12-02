import { PQCProvider } from './PQCProvider.js';
export interface EncryptedPayload {
    algorithm: string;
    keyId?: string;
    kemCiphertextBase64: string;
    nonceBase64: string;
    authTagBase64: string;
    ciphertextBase64: string;
}
export declare class HybridEncryptionService {
    private pqcProvider;
    private readonly HKDF_INFO;
    constructor(pqcProvider: PQCProvider);
    /**
     * Encrypts plaintext string using a fresh symmetric key encapsulated for the given recipient public key.
     * Derives a 256-bit AES key using HKDF-SHA-256 with domain separation context.
     */
    encrypt(plaintext: string, recipientPublicKey: Uint8Array, keyId?: string): Promise<EncryptedPayload>;
    /**
     * Decrypts a payload using the recipient's private key.
     * Supports both HKDF-SHA256 derived keys and legacy direct-slice keys for backward compatibility.
     */
    decrypt(payload: EncryptedPayload, recipientPrivateKey: Uint8Array): Promise<string>;
}
