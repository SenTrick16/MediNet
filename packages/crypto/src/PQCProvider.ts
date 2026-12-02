export interface KeyPair {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
}

export interface KEMResult {
  sharedSecret: Uint8Array;
  ciphertext: Uint8Array;
}

export interface PQCProvider {
  // Key Encapsulation Mechanism (ML-KEM)
  generateKEMKeyPair(): Promise<KeyPair> | KeyPair;
  encapsulate(publicKey: Uint8Array): Promise<KEMResult> | KEMResult;
  decapsulate(privateKey: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> | Uint8Array;

  // Digital Signatures (ML-DSA)
  generateSignatureKeyPair(): Promise<KeyPair> | KeyPair;
  sign(message: Uint8Array, privateKey: Uint8Array): Promise<Uint8Array> | Uint8Array;
  verify(message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array): Promise<boolean> | boolean;
}
