export declare class KeyProtectionService {
    private masterKek;
    private readonly HKDF_INFO;
    constructor(customKek?: string);
    /**
     * Wraps a raw base64-encoded private key using AES-256-GCM envelope encryption.
     * Format: enc:v1:<saltBase64>:<ivBase64>:<tagBase64>:<ciphertextBase64>
     */
    wrapPrivateKey(rawPrivateKeyBase64: string): string;
    /**
     * Unwraps an encrypted private key.
     * If the input is legacy unencrypted base64, returns it as-is for backward compatibility.
     */
    unwrapPrivateKey(wrappedOrRawPrivateKey: string): string;
    isWrapped(keyString: string): boolean;
}
