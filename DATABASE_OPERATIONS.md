# CityCare Hospital Management System - Database Operations & Migration Guide

This document defines standard operating procedures (SOP) for database management, backup, safe migrations, cryptographic key retention, and seed operations for the single-hospital deployment.

---

## 1. Database Architecture

- **Engine:** SQLite (Development / Single-Server Hospital Appliance) with WAL (Write-Ahead Logging) mode enabled.
- **ORM:** Prisma Client with typed models and referential actions.
- **Location:** `packages/database/prisma/dev.db`.
- **Target Schema:** Defined in `packages/database/prisma/schema.prisma`.

---

## 2. Safe Database Backup Procedures

Because medical records and cryptographic audit logs are legally sensitive, backups must be executed routinely and with point-in-time consistency.

### 2.1 Online Hot Backup (Recommended)
To take an online backup without stopping the hospital application:

```bash
# Windows PowerShell
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = "packages/database/backups/hospital_backup_$timestamp.db"
New-Item -ItemType Directory -Force -Path "packages/database/backups"

# Using SQLite VACUUM INTO for consistent snapshot
sqlite3 packages/database/prisma/dev.db "VACUUM INTO '$backupFile';"
```

### 2.2 Offline Cold Backup
1. Stop backend services:
   ```bash
   # Ensure all background Node processes are stopped
   ```
2. Copy `dev.db`, `dev.db-wal`, and `dev.db-shm`:
   ```bash
   Copy-Item packages/database/prisma/dev.db* packages/database/backups/
   ```
3. Restart backend service.

### 2.3 Automated Backup Cron
Automate backups at least every 6 hours and store encrypted snapshots in offline/offsite storage.

---

## 3. Database Migration Procedures

### 3.1 Applying Schema Updates Safely
When modifying `schema.prisma`:

1. **Always backup** the current database first:
   ```bash
   sqlite3 packages/database/prisma/dev.db ".backup 'packages/database/backups/pre_migration_backup.db'"
   ```
2. **Apply schema changes**:
   ```bash
   cd packages/database
   npx prisma db push
   # For formal migration tracking in production:
   # npx prisma migrate deploy
   ```
3. **Regenerate Prisma Client**:
   ```bash
   npx prisma generate
   ```
4. **Run Automated Test Suite** to verify data integrity:
   ```bash
   npm test
   ```

### 3.2 Rollback Procedure
If a migration causes runtime anomalies:
1. Stop the application server.
2. Restore the pre-migration snapshot:
   ```bash
   Copy-Item "packages/database/backups/pre_migration_backup.db" "packages/database/prisma/dev.db" -Force
   ```
3. Re-run `npx prisma generate`.
4. Restart application.

---

## 4. Protected Seeding & Anti-Wipe Policy

The seed script (`packages/database/prisma/seed.ts`) contains an automated guard to prevent catastrophic accidental data loss:

- **Default Behavior:** If the database already contains records, `npm run seed` will **refuse to delete existing data** and exit safely.
- **Forced Reset (Development Only):** If an engineer explicitly intends to wipe and re-initialize demo data:
  ```bash
  $env:FORCE_DB_RESET="true"; npx tsx prisma/seed.ts
  ```

---

## 5. Cryptographic Key Retention and Rotation Policy

1. **Private Key Protection:**
   - Private keys in `CryptographicKey.privateKeyBytes` are protected using AES-256-GCM envelope encryption via `KeyProtectionService`.
   - The master key encrypting key is provided via `PQC_MASTER_KEK`.
2. **Key Rotation:**
   - When ML-KEM encryption keys or ML-DSA signature keys rotate, previous keys are marked `status: 'RETIRED'`.
   - **Never delete retired cryptographic keys from the database.** Patient medical records and historical signed PDF reports reference the historical `keyId` and require the historical key for decryption and audit verification.
3. **Key Revocation:**
   - If a key is compromised, mark `status: 'REVOKED'` and set `revokedAt: new Date()`.
   - The report verification engine (`/api/reports/:id/verify`) checks revocation timestamps:
     - Signatures created **after** key revocation are rejected as invalid.
     - Signatures created **before** key revocation will verify mathematically but surface an explicit post-revocation audit warning.
