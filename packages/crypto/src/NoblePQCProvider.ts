import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { PQCProvider, KeyPair, KEMResult } from './PQCProvider.js';

export class NoblePQCProvider implements PQCProvider {
  
  // --- ML-KEM ---
  generateKEMKeyPair(): KeyPair {
    const keys = ml_kem768.keygen();
    return {
      publicKey: keys.publicKey,
      privateKey: keys.secretKey,
    };
  }

  encapsulate(publicKey: Uint8Array): KEMResult {
    const { sharedSecret, cipherText } = ml_kem768.encapsulate(publicKey);
    return { sharedSecret, ciphertext: cipherText };
  }

  decapsulate(privateKey: Uint8Array, ciphertext: Uint8Array): Uint8Array {
    return ml_kem768.decapsulate(ciphertext, privateKey);
  }

  // --- ML-DSA ---
  generateSignatureKeyPair(): KeyPair {
    const keys = ml_dsa65.keygen();
    return {
      publicKey: keys.publicKey,
      privateKey: keys.secretKey,
    };
  }

  sign(message: Uint8Array, privateKey: Uint8Array): Uint8Array {
    return ml_dsa65.sign(message, privateKey);
  }

  verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean {
    return ml_dsa65.verify(signature, message, publicKey);
  }
}
