import { PrismaClient } from '@hms/database';
import { NoblePQCProvider, KeyProtectionService } from '@hms/crypto';
import { ENV } from '../config/env.js';

export class KeyManagerService {
  private keyProtection: KeyProtectionService;

  constructor(
    private prisma: PrismaClient,
    private pqcProvider: NoblePQCProvider
  ) {
    this.keyProtection = new KeyProtectionService(ENV.PQC_MASTER_KEK);
  }

  /**
   * Retrieves or auto-initializes the active ML-DSA-65 signing key for a given hospital (or platform).
   * Returns unwrapped private key in memory for signing.
   */
  async getActiveSigningKey(hospitalId?: string | null) {
    const whereClause: any = { purpose: 'SIGNATURE', status: 'ACTIVE' };
    if (hospitalId) {
      whereClause.hospitalId = hospitalId;
    }

    let key = await this.prisma.cryptographicKey.findFirst({
      where: whereClause,
      orderBy: { version: 'desc' }
    });

    if (!key) {
      const signatureKeys = this.pqcProvider.generateSignatureKeyPair();
      const rawPrivBase64 = Buffer.from(signatureKeys.privateKey).toString('base64');
      const wrappedPriv = this.keyProtection.wrapPrivateKey(rawPrivBase64);

      key = await this.prisma.cryptographicKey.create({
        data: {
          hospitalId: hospitalId || null,
          algorithm: 'ML-DSA-65',
          purpose: 'SIGNATURE',
          version: 1,
          status: 'ACTIVE',
          keyEncryptionType: 'LOCAL_KEK',
          publicKeyBytes: Buffer.from(signatureKeys.publicKey).toString('base64'),
          privateKeyBytes: wrappedPriv
        }
      });
    }

    if (!key.privateKeyBytes) {
      throw new Error(`Signing key ${key.id} has no private key data available`);
    }

    const rawPrivBase64 = this.keyProtection.unwrapPrivateKey(key.privateKeyBytes);

    // Auto-migrate legacy unencrypted keys in DB
    if (!this.keyProtection.isWrapped(key.privateKeyBytes)) {
      const newlyWrapped = this.keyProtection.wrapPrivateKey(rawPrivBase64);
      await this.prisma.cryptographicKey.update({
        where: { id: key.id },
        data: { privateKeyBytes: newlyWrapped, keyEncryptionType: 'LOCAL_KEK' }
      });
    }

    return {
      id: key.id,
      hospitalId: key.hospitalId,
      algorithm: key.algorithm,
      version: key.version,
      publicKeyBytes: Buffer.from(key.publicKeyBytes, 'base64'),
      privateKeyBytes: Buffer.from(rawPrivBase64, 'base64'),
      status: key.status
    };
  }

  /**
   * Retrieves a signing key by its specific ID.
   * Used for report verification to handle both current and historical keys.
   */
  async getSigningKeyById(keyId: string) {
    const key = await this.prisma.cryptographicKey.findUnique({
      where: { id: keyId },
      include: { hospital: true }
    });

    if (!key) return null;

    return {
      id: key.id,
      hospitalId: key.hospitalId,
      hospitalName: key.hospital?.name,
      algorithm: key.algorithm,
      version: key.version,
      status: key.status,
      publicKeyBytes: Buffer.from(key.publicKeyBytes, 'base64'),
      createdAt: key.createdAt,
      revokedAt: key.revokedAt,
      expiresAt: key.expiresAt
    };
  }

  /**
   * Retrieves or auto-initializes the active ML-KEM-768 encryption key for a given hospital (or platform).
   */
  async getActiveEncryptionKey(hospitalId?: string | null) {
    const whereClause: any = { purpose: 'ENCRYPTION', status: 'ACTIVE' };
    if (hospitalId) {
      whereClause.hospitalId = hospitalId;
    }

    let key = await this.prisma.cryptographicKey.findFirst({
      where: whereClause,
      orderBy: { version: 'desc' }
    });

    if (!key) {
      const kemKeys = this.pqcProvider.generateKEMKeyPair();
      const rawPrivBase64 = Buffer.from(kemKeys.privateKey).toString('base64');
      const wrappedPriv = this.keyProtection.wrapPrivateKey(rawPrivBase64);

      key = await this.prisma.cryptographicKey.create({
        data: {
          hospitalId: hospitalId || null,
          algorithm: 'ML-KEM-768',
          purpose: 'ENCRYPTION',
          version: 1,
          status: 'ACTIVE',
          keyEncryptionType: 'LOCAL_KEK',
          publicKeyBytes: Buffer.from(kemKeys.publicKey).toString('base64'),
          privateKeyBytes: wrappedPriv
        }
      });
    }

    if (!key.privateKeyBytes) {
      throw new Error(`Encryption key ${key.id} has no private key data available`);
    }

    const rawPrivBase64 = this.keyProtection.unwrapPrivateKey(key.privateKeyBytes);

    if (!this.keyProtection.isWrapped(key.privateKeyBytes)) {
      const newlyWrapped = this.keyProtection.wrapPrivateKey(rawPrivBase64);
      await this.prisma.cryptographicKey.update({
        where: { id: key.id },
        data: { privateKeyBytes: newlyWrapped, keyEncryptionType: 'LOCAL_KEK' }
      });
    }

    return {
      id: key.id,
      hospitalId: key.hospitalId,
      algorithm: key.algorithm,
      version: key.version,
      publicKeyBytes: Buffer.from(key.publicKeyBytes, 'base64'),
      privateKeyBytes: Buffer.from(rawPrivBase64, 'base64'),
      status: key.status
    };
  }

  /**
   * Retrieves an encryption key by keyId, or falls back to active encryption key.
   * Enables safe key rotation: old patient data can always be decrypted with historical keys.
   */
  async getEncryptionKeyById(keyId?: string, hospitalId?: string | null) {
    if (keyId) {
      const key = await this.prisma.cryptographicKey.findUnique({
        where: { id: keyId }
      });
      if (key && key.privateKeyBytes) {
        const rawPrivBase64 = this.keyProtection.unwrapPrivateKey(key.privateKeyBytes);
        return {
          id: key.id,
          hospitalId: key.hospitalId,
          algorithm: key.algorithm,
          version: key.version,
          publicKeyBytes: Buffer.from(key.publicKeyBytes, 'base64'),
          privateKeyBytes: Buffer.from(rawPrivBase64, 'base64'),
          status: key.status
        };
      }
    }
    return this.getActiveEncryptionKey(hospitalId);
  }

  /**
   * Rotate keys for a hospital: retires current active keys and generates fresh version.
   */
  async rotateKeys(hospitalId: string) {
    // 1. Retire active keys
    await this.prisma.cryptographicKey.updateMany({
      where: { hospitalId, status: 'ACTIVE' },
      data: { status: 'RETIRED' }
    });

    // 2. Generate new keys
    const newSigning = await this.getActiveSigningKey(hospitalId);
    const newEncryption = await this.getActiveEncryptionKey(hospitalId);

    return {
      signingKeyId: newSigning.id,
      encryptionKeyId: newEncryption.id,
      status: 'ROTATED'
    };
  }
}
