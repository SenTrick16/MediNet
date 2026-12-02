import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
export class NoblePQCProvider {
    // --- ML-KEM ---
    generateKEMKeyPair() {
        const keys = ml_kem768.keygen();
        return {
            publicKey: keys.publicKey,
            privateKey: keys.secretKey,
        };
    }
    encapsulate(publicKey) {
        const { sharedSecret, cipherText } = ml_kem768.encapsulate(publicKey);
        return { sharedSecret, ciphertext: cipherText };
    }
    decapsulate(privateKey, ciphertext) {
        return ml_kem768.decapsulate(ciphertext, privateKey);
    }
    // --- ML-DSA ---
    generateSignatureKeyPair() {
        const keys = ml_dsa65.keygen();
        return {
            publicKey: keys.publicKey,
            privateKey: keys.secretKey,
        };
    }
    sign(message, privateKey) {
        return ml_dsa65.sign(message, privateKey);
    }
    verify(message, signature, publicKey) {
        return ml_dsa65.verify(signature, message, publicKey);
    }
}
