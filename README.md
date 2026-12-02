# Post-Quantum Cryptography (PQC) Based Multi-Hospital Management System

A secure, multi-tenant healthcare platform integrating NIST-standardized Post-Quantum Cryptography (**ML-KEM-768** / FIPS 203 and **ML-DSA-65** / FIPS 204) with **AES-256-GCM** authenticated encryption and role-based access control.

---

## 📌 Project Overview
- **Multi-Hospital Tenancy**: Independent configurations, distinct hospital branding (Apollo, City Care, Sunrise, LifeLine), separate signing keys, and patient-consented record transfers.
- **Role-Based Portals**:
  - **Patient Portal**: Search doctors, book consultations, track status, view/download officially signed reports.
  - **Doctor Portal**: Daily appointment queue, clinical diagnosis, prescriptions, draft management.
  - **Hospital Admin Portal**: Clinical report review, one-click ML-DSA-65 post-quantum signing, doctor rostering.
  - **Super Admin Portal**: Network-wide oversight, cryptographic key lifecycle (generation, rotation, revocation), audit logs.
  - **Public Verification (`/verify`)**: Zero-setup, client-side drag-and-drop verification of PDF reports with instant tamper detection.

---

## 🚀 Quick Start Guide (Running After Unzipping)

### Prerequisites
- **Node.js**: v18 or higher (v20+ recommended)
- **npm**: v9 or higher

### Step 1: Install Dependencies
Open your terminal in the unzipped project folder and run:
```bash
npm install
```

### Step 2: Start the Application

You can run both services using **two terminals** (or VS Code Split Terminal):

#### Terminal 1 — Backend API Server (Port 4000):
```bash
npm run dev:api
```
*Backend runs on: `http://localhost:4000` (Health check: `http://localhost:4000/health`)*

#### Terminal 2 — Frontend Web Portal (Port 3000):
```bash
npm run dev:web
```
*Frontend runs on: `http://localhost:3000`*

*(Alternatively, in VS Code press `Ctrl + Shift + B` to run the pre-configured task **Start Full Project**).*

---

## 🔑 Demo Login Accounts

All accounts use the default password: **`Password123!`**

| Role | Hospital | Email | Notes |
| :--- | :--- | :--- | :--- |
| **Patient** | Apollo / City Care | `aditya@example.com` | Appointments, history & PDF downloads |
| **Doctor** | Apollo Hospital | `dr.karan@apollo.org` | Neurology (or `dr.anjali@apollo.org`) |
| **Doctor** | City Care Hospital | `dr.ram@citycare.org` | General Medicine (or `dr.priya@citycare.org`) |
| **Hospital Admin** | Apollo Hospital | `admin@apollo.org` | Review & ML-DSA sign Apollo reports |
| **Hospital Admin** | City Care Hospital | `admin@citycare.org` | Review & ML-DSA sign City Care reports |
| **Super Admin** | Central Network | `superadmin@pqc-health.gov.in` | Network oversight & PQC key management |

---

## 🛡️ Verifying Reports (`/verify`)
1. In the Patient Portal, download any approved medical report (PDF).
2. Navigate to `http://localhost:3000/verify`.
3. Drag and drop the downloaded PDF file into the dropzone.
4. Click **Verify Cryptographic Signature**.
5. The system performs a SHA-256 hash check and verifies the signature using the issuing hospital's active public key.

---

## 📁 Repository Structure
```
├── apps/
│   ├── api/             # Express 5 / Node.js Backend API
│   └── web/             # Next.js 15 / React 19 Frontend Web App
├── packages/
│   ├── crypto/          # Post-quantum cryptographic engine (@hms/crypto)
│   └── database/        # Prisma ORM & SQLite database (dev.db)
├── .vscode/             # VS Code build tasks and run configurations
├── README.md            # Setup and user documentation
└── PQC_Hospital_Management_System_Final_Presentation.pptx # Final Presentation
```
