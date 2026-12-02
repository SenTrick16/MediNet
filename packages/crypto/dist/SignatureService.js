import { createHash } from 'crypto';
export class SignatureService {
    pqcProvider;
    constructor(pqcProvider) {
        this.pqcProvider = pqcProvider;
    }
    /**
     * Hashes the exact document bytes (e.g., PDF) and signs the hash using ML-DSA.
     * Although ML-DSA can sign large messages directly, hashing first (Hash-then-Sign)
     * is common for large documents to reduce overhead and memory footprint,
     * as long as the hash is collision-resistant (SHA-256 or SHA-384).
     */
    async signDocument(documentBytes, privateKey) {
        // 1. Hash the document bytes
        const hash = createHash('sha256').update(documentBytes).digest();
        // 2. Sign the hash
        const signature = await this.pqcProvider.sign(hash, privateKey);
        return {
            algorithm: 'ML-DSA-65+SHA256',
            documentHash: hash.toString('hex'),
            signatureBase64: Buffer.from(signature).toString('base64'),
        };
    }
    /**
     * Verifies the signature of the exact document bytes.
     */
    async verifyDocument(documentBytes, signatureBase64, publicKey) {
        // 1. Hash the document bytes (must match the signing process)
        const hash = createHash('sha256').update(documentBytes).digest();
        // 2. Verify signature
        const signature = Buffer.from(signatureBase64, 'base64');
        return this.pqcProvider.verify(hash, signature, publicKey);
    }
}
