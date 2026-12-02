import { PQCProvider, KeyPair, KEMResult } from './PQCProvider.js';
export declare class NoblePQCProvider implements PQCProvider {
    generateKEMKeyPair(): KeyPair;
    encapsulate(publicKey: Uint8Array): KEMResult;
    decapsulate(privateKey: Uint8Array, ciphertext: Uint8Array): Uint8Array;
    generateSignatureKeyPair(): KeyPair;
    sign(message: Uint8Array, privateKey: Uint8Array): Uint8Array;
    verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): boolean;
}
