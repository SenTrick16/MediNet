import { PQCProvider } from './PQCProvider.js';
export interface SignatureResult {
    algorithm: string;
    documentHash: string;
    signatureBase64: string;
}
export declare class SignatureService {
    private pqcProvider;
    constructor(pqcProvider: PQCProvider);
    /**
     * Hashes the exact document bytes (e.g., PDF) and signs the hash using ML-DSA.
     * Although ML-DSA can sign large messages directly, hashing first (Hash-then-Sign)
     * is common for large documents to reduce overhead and memory footprint,
     * as long as the hash is collision-resistant (SHA-256 or SHA-384).
     */
    signDocument(documentBytes: Buffer, privateKey: Uint8Array): Promise<SignatureResult>;
    /**
     * Verifies the signature of the exact document bytes.
     */
    verifyDocument(documentBytes: Buffer, signatureBase64: string, publicKey: Uint8Array): Promise<boolean>;
}
