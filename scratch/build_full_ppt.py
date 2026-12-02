import os
import copy
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

def build_presentation():
    template_path = r'scratch\template.pptx'
    output_path = r'PQC_Hospital_Management_System_Final_Presentation.pptx'
    arch_img_path = r'scratch\system_architecture_diagram.png'
    uml_img_path = r'scratch\uml_sequence_diagram.png'

    prs = Presentation(template_path)

    # Colors
    NAVY = RGBColor(15, 43, 107)         # #0f2b6b
    DARK_BLUE = RGBColor(12, 35, 86)     # #0c2356
    TEXT_DARK = RGBColor(15, 23, 42)     # #0f172a
    SLATE = RGBColor(71, 85, 105)        # #475569
    EMERALD = RGBColor(5, 150, 105)      # #059669
    ROYAL_BLUE = RGBColor(37, 99, 235)   # #2563eb
    WHITE = RGBColor(255, 255, 255)

    def set_title(slide, text):
        for sh in slide.shapes:
            if sh.has_text_frame and ("Title" in sh.name or sh.top < Inches(1.1)):
                tf = sh.text_frame
                tf.text = text
                p = tf.paragraphs[0]
                p.font.bold = True
                p.font.size = Pt(36)
                p.font.color.rgb = DARK_BLUE
                p.font.name = "Segoe UI"
                return sh
        return None

    def update_footer(slide, slide_num, date_str="25/11/2026"):
        for sh in slide.shapes:
            if sh.has_text_frame:
                for p in sh.text_frame.paragraphs:
                    txt = p.text.strip()
                    if "25-11-2026" in txt or "06/10/2026" in txt or "25/11/2026" in txt:
                        p.text = date_str
                        p.font.size = Pt(11)
                        p.font.color.rgb = WHITE
                        p.font.name = "Segoe UI"
                    elif txt.isdigit() and int(txt) < 50:
                        p.text = str(slide_num)
                        p.font.size = Pt(11)
                        p.font.color.rgb = WHITE
                        p.font.name = "Segoe UI"
                    elif "International Institute of Information Technology" in txt:
                        p.font.size = Pt(11)
                        p.font.color.rgb = WHITE
                        p.font.name = "Segoe UI"

    def populate_clean_bullets(shape, items, base_size=13.5):
        tf = shape.text_frame
        tf.clear()
        tf.word_wrap = True
        
        for idx, item in enumerate(items):
            p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
            p.space_after = Pt(7)
            p.space_before = Pt(2)
            
            if isinstance(item, tuple):
                bold_txt, reg_txt = item
                r1 = p.add_run()
                r1.text = bold_txt + " "
                r1.font.bold = True
                r1.font.size = Pt(base_size)
                r1.font.color.rgb = TEXT_DARK
                r1.font.name = "Segoe UI"
                
                r2 = p.add_run()
                r2.text = reg_txt
                r2.font.bold = False
                r2.font.size = Pt(base_size)
                r2.font.color.rgb = SLATE
                r2.font.name = "Segoe UI"
            else:
                r = p.add_run()
                r.text = item
                r.font.size = Pt(base_size)
                r.font.color.rgb = TEXT_DARK
                r.font.name = "Segoe UI"

    # ==========================================
    # SLIDE 1: TITLE SLIDE
    # ==========================================
    s1 = prs.slides[0]
    for sh in s1.shapes:
        if sh.has_text_frame:
            for p in sh.text_frame.paragraphs:
                if "06/10/2026" in p.text:
                    p.text = "Date: 25/11/2026"
                    p.font.color.rgb = WHITE
                    p.font.size = Pt(16)
                    p.font.bold = True

    # ==========================================
    # SLIDE 2: CONTENT (AGENDA)
    # ==========================================
    s2 = prs.slides[1]
    set_title(s2, "Content")
    update_footer(s2, 2)
    for sh in s2.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            content_items = [
                "1.  Introduction",
                "2.  Motivation: Issues and Challenges",
                "3.  Literature Review",
                "4.  Problem Definition",
                "5.  Research Gap",
                "6.  Objectives",
                "7.  Proposed Framework / Methodology",
                "8.  Cryptographic Framework (ML-KEM-768 & ML-DSA-65)",
                "9.  Patient / Doctor / Admin Workflow",
                "10. System Architecture & UML Sequence Flow",
                "11. System Module & Database Description",
                "12. Experimental & Cryptographic Testing Results",
                "13. Security Analysis",
                "14. Conclusion",
                "15. Future Directions"
            ]
            tf = sh.text_frame
            tf.clear()
            tf.word_wrap = True
            for idx, item in enumerate(content_items):
                p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
                p.space_after = Pt(4)
                r = p.add_run()
                r.text = item
                r.font.size = Pt(13.5)
                r.font.name = "Segoe UI"
                r.font.bold = True if idx in [0, 6, 7, 9, 11, 12] else False
                r.font.color.rgb = DARK_BLUE if idx in [0, 6, 7, 9, 11, 12] else TEXT_DARK

    # ==========================================
    # SLIDE 3: INTRODUCTION
    # ==========================================
    s3 = prs.slides[2]
    set_title(s3, "Introduction")
    update_footer(s3, 3)
    for sh in s3.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Sensitive Healthcare Information:", "Hospitals handle highly confidential electronic health records (EHR), diagnostic lab results, prescriptions, and cross-hospital transfers."),
                ("Vulnerability to Quantum Attacks:", "Emerging large-scale quantum computers running Shor's algorithm will break traditional public-key cryptosystems (RSA, ECC, ECDSA)."),
                ("Post-Quantum Cryptography (PQC):", "Standardized lattice-based mathematics designed by NIST to resist both classical and cryptanalytically relevant quantum computers (CRQC)."),
                ("Core Project Implementation:", "Engineered an end-to-end, multi-hospital management system embedding live post-quantum primitives into daily clinical workflows."),
                ("Dedicated Healthcare Portals:", "Role-tailored portals for Patients, Doctors, Hospital Admins, and Central Super Admin."),
                ("NIST Standardized Algorithms:", "Deploys ML-KEM-768 (FIPS 203) for quantum-secure key exchange and ML-DSA-65 (FIPS 204) for tamper-proof digital report signing.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 4: MOTIVATION: ISSUES AND CHALLENGES
    # ==========================================
    s4 = prs.slides[3]
    set_title(s4, "Motivation: Issues and Challenges")
    update_footer(s4, 4)
    for sh in s4.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Long Lifespan of Medical Records:", "Protected Health Information (PHI) remains sensitive for decades; a single cryptographic breach exposes permanent patient clinical history."),
                ("Danger of Document Tampering:", "Unauthorized modification of diagnoses, treatment plans, or dosage amounts directly endangers patient lives and incurs legal liability."),
                ("Harvest Now, Decrypt Later (HNDL):", "Adversaries can record encrypted hospital communications today to decrypt them retroactively once quantum hardware matures."),
                ("Multi-Hospital Interoperability Gaps:", "Independent healthcare institutions (Apollo, City Care, Sunrise, LifeLine) lack cryptographic mechanisms to verify shared records without centralized private keys."),
                ("Need for Immediate Public Verification:", "Patients, pharmacies, and insurance providers require instant, client-side proof of report authenticity without needing specialized cryptographic software.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 5: LITERATURE REVIEW (TABLE)
    # ==========================================
    s5 = prs.slides[4]
    set_title(s5, "Literature Review")
    update_footer(s5, 5)
    for sh in s5.shapes:
        if sh.has_table:
            table = sh.table
            rows_data = [
                ['Reference & Year', 'Cryptographic Technique', 'Healthcare Application', 'Identified Limitations'],
                ['Kumar et al., 2023', 'Kyber + AES-GCM', 'Secure eHealth Records', 'Focuses solely on encryption; no ML-DSA digital report signing'],
                ['Olushola & Meenakshi, 2026', 'ML-KEM + ML-DSA + AES-GCM', 'PQC Secure Communication', 'Theoretical simulation; lacks multi-tenant hospital workflows & UI'],
                ['Desai et al., 2026', 'ML-KEM-768 + AES-256 + ML-DSA-65', 'Healthcare Data Pipeline', 'Tailored strictly to pharmacovigilance; lacks clinician/patient portals'],
                ['CITADEL, 2026', 'ML-KEM-768 + ML-DSA + Blockchain', 'Privacy-Preserving EHR', 'Heavy blockchain consensus overhead; impractical for low-latency clinical operations'],
                ['Our Proposed System', 'ML-KEM-768 + ML-DSA-65 + AES-GCM', 'Full-Stack Multi-Hospital HMS', 'Overcomes all gaps: live FIPS 204 PDF signing, client verify, multi-hospital tenancy']
            ]
            
            # Position table cleanly below title and above bottom footer
            sh.top = Inches(1.36)
            sh.height = Inches(4.35)

            if len(table.rows) == 5:
                tr = table._tbl.tr_lst[-1]
                table._tbl.append(copy.deepcopy(tr))
                
            for r_idx, row in enumerate(table.rows):
                if r_idx < len(rows_data):
                    for c_idx, cell in enumerate(row.cells):
                        cell.text = rows_data[r_idx][c_idx]
                        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                        cell.margin_top = Inches(0.02)
                        cell.margin_bottom = Inches(0.02)
                        p = cell.text_frame.paragraphs[0]
                        p.alignment = PP_ALIGN.CENTER if r_idx == 0 else PP_ALIGN.LEFT
                        if r_idx == 0:
                            cell.fill.solid()
                            cell.fill.fore_color.rgb = DARK_BLUE
                            p.runs[0].font.bold = True
                            p.runs[0].font.color.rgb = WHITE
                            p.runs[0].font.size = Pt(10)
                        elif r_idx == len(table.rows) - 1:
                            cell.fill.solid()
                            cell.fill.fore_color.rgb = RGBColor(240, 253, 244)
                            p.runs[0].font.bold = True
                            p.runs[0].font.color.rgb = EMERALD if c_idx == 3 else DARK_BLUE
                            p.runs[0].font.size = Pt(8.6)
                        else:
                            cell.fill.solid()
                            cell.fill.fore_color.rgb = RGBColor(255, 255, 255) if r_idx % 2 == 1 else RGBColor(241, 245, 249)
                            p.runs[0].font.size = Pt(8.6)
                            p.runs[0].font.color.rgb = TEXT_DARK if c_idx == 0 else SLATE

    # ==========================================
    # SLIDE 6: PROBLEM DEFINITION
    # ==========================================
    s6 = prs.slides[5]
    set_title(s6, "Problem Definition")
    update_footer(s6, 6)
    for sh in s6.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Administrative vs. Cryptographic Focus:", "Current hospital software prioritizes scheduling, billing, and basic record viewing, leaving security to obsolete perimeter protocols."),
                ("Long-Term Quantum Vulnerability:", "Traditional asymmetric encryption (RSA-2048, ECC) cannot provide long-term confidentiality against post-quantum adversaries."),
                ("Absence of Verifiable Report Provenance:", "Healthcare systems lack cryptographic mechanisms to verify that downloaded medical reports originated from an authentic doctor and hospital."),
                ("Multi-Hospital Interoperability Deficit:", "No unified, standardized platform currently integrates PQC key establishment, AES-256-GCM data encryption, and post-quantum digital signatures across independent hospital facilities."),
                ("Core Problem Statement:", "To design, develop, and evaluate a quantum-resistant multi-hospital management system implementing NIST FIPS 203 (ML-KEM) and FIPS 204 (ML-DSA) with seamless patient, doctor, and admin workflows.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 7: RESEARCH GAP
    # ==========================================
    s7 = prs.slides[6]
    set_title(s7, "Research Gap")
    update_footer(s7, 7)
    for sh in s7.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("1. Practical PQC Integration in Healthcare Workflows:", "Most literature benchmarks PQC algorithms in synthetic command-line environments; practical integration into interactive clinical web portals and REST APIs remains unexplored."),
                ("2. Verifiable Medical-Report Authenticity:", "Secure database storage alone does not protect medical reports once exported as PDF documents. A quantum-resistant document signing and tamper-detection mechanism is required."),
                ("3. Multi-Tenant Key Lifecycle Management:", "Prior works do not address multi-hospital tenant isolation where each hospital facility requires independent signing keys, rotation schedules, and revocation checks."),
                ("4. Frictionless Client-Side Verification:", "Existing cryptographic systems require complex CLI tools or local keychains. There is a need for zero-setup, browser-based drag-and-drop verification accessible to patients and third parties.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 8: OBJECTIVES
    # ==========================================
    s8 = prs.slides[7]
    set_title(s8, "Objectives")
    update_footer(s8, 8)
    for sh in s8.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("1. Develop Multi-Portal Architecture:", "Engineer responsive web portals for Patients, Doctors, Hospital Admins, and Super Admins."),
                ("2. Implement Post-Quantum Key Establishment:", "Deploy NIST FIPS 203 ML-KEM-768 for quantum-resistant shared secret encapsulation and decapsulation."),
                ("3. Ensure Sensitive Data Confidentiality:", "Use AES-256-GCM authenticated encryption for patient demographics, clinical notes, and diagnosis data."),
                ("4. Implement Quantum-Resistant Digital Signatures:", "Deploy SHA-256 + NIST FIPS 204 ML-DSA-65 to digitally sign official hospital-branded medical report PDFs."),
                ("5. Provide Zero-Setup Report Verification:", "Build a public web interface (`/verify`) supporting drag-and-drop PDF verification with instant hash validation."),
                ("6. Enforce Hospital Tenant Isolation & Auditing:", "Implement strict multi-tenant access boundaries, patient-consented record transfers, and immutable audit logging.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 9: PROPOSED FRAMEWORK / METHODOLOGY
    # ==========================================
    s9 = prs.slides[8]
    set_title(s9, "Proposed Framework/Methodology")
    update_footer(s9, 9)
    for sh in s9.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            steps = [
                ("User Authentication:", "Argon2id password hashing & JWT token session."),
                ("Role & Tenant Guards:", "Enforces role boundaries & hospital tenancy."),
                ("Appointment Lifecycle:", "Patient booking with auto-cancellation of past slots."),
                ("Clinical Consultation:", "Doctor drafts symptoms, diagnosis, and prescription."),
                ("Administrative Review:", "Hospital admin verifies report accuracy."),
                ("Branded PDF Compilation:", "Formats hospital header, tagline, and details."),
                ("Document Hashing:", "SHA-256 cryptographic digest of exact PDF bytes."),
                ("ML-DSA-65 Digital Signing:", "Hospital private key signs the document hash."),
                ("Database Persistence:", "Encrypted report record, signature, & audit log saved."),
                ("Public Tamper Verification:", "Drag-and-drop verification at /verify.")
            ]
            tf = sh.text_frame
            tf.clear()
            tf.word_wrap = True
            for idx, (label, desc) in enumerate(steps):
                p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
                p.space_after = Pt(3.5)
                r1 = p.add_run()
                r1.text = label + " "
                r1.font.bold = True
                r1.font.color.rgb = DARK_BLUE
                r1.font.size = Pt(11)
                r2 = p.add_run()
                r2.text = desc
                r2.font.color.rgb = SLATE
                r2.font.size = Pt(11)

    # ==========================================
    # SLIDE 10: CRYPTOGRAPHIC FRAMEWORK
    # ==========================================
    s10 = prs.slides[9]
    set_title(s10, "Cryptographic Framework")
    update_footer(s10, 10)

    # ==========================================
    # SLIDE 11: PATIENT / DOCTOR / ADMIN WORKFLOW
    # ==========================================
    s11 = prs.slides[10]
    set_title(s11, "Patient / Doctor / Admin Workflow")
    update_footer(s11, 11)
    
    for sh in s11.shapes:
        if sh.has_text_frame:
            txt = sh.text_frame.text
            if "Patient" in txt and "Doctor" not in txt and "Admin" not in txt:
                populate_clean_bullets(sh, [
                    ("Patient Portal", ""),
                    ("Secure Authentication:", "JWT-based session with Argon2id password verification."),
                    ("Doctor Booking:", "Select hospital & physician; 30-min increments."),
                    ("Appointment Tracking:", "Real-time status updates (Approved/Cancelled)."),
                    ("Report Repository:", "Download officially signed, hospital-branded PDFs."),
                    ("Transfer Consent:", "Authorize cross-hospital record sharing with scope control.")
                ], base_size=11.5)
            elif "Doctor" in txt and "Patient" not in txt:
                populate_clean_bullets(sh, [
                    ("Doctor Portal", ""),
                    ("Consultation Schedule:", "Access daily approved patient appointment queue."),
                    ("Clinical Reporting:", "Document presenting symptoms & clinical diagnoses."),
                    ("Prescription Entry:", "Input structured treatment plans and clinical notes."),
                    ("Draft Management:", "Save incremental drafts without exposing to patient."),
                    ("Admin Submission:", "Submit finalized report for administrative review.")
                ], base_size=11.5)
            elif "Admin" in txt and "Patient" not in txt:
                populate_clean_bullets(sh, [
                    ("Admin & Super Admin", ""),
                    ("Report Review:", "Evaluate clinical findings & prescription details."),
                    ("ML-DSA-65 Signing:", "Approve & sign reports with hospital private key."),
                    ("Doctor Management:", "Roster physicians and manage clinical departments."),
                    ("Inter-Hospital Transfers:", "Review and fulfill incoming transfer requests."),
                    ("Key Lifecycle & Audit:", "Monitor key rotation, status, and immutable logs.")
                ], base_size=11.5)

    # ==========================================
    # SLIDE 12: SYSTEM MODULE & DATABASE DESCRIPTION (Old Slide 12)
    # ==========================================
    s12 = prs.slides[11]
    set_title(s12, "System Module & Database Description")
    update_footer(s12, 14) # Will become slide 14 after inserting 2 diagrams
    for sh in s12.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Frontend Presentation Layer:", "Next.js 15, React 19, Tailwind CSS, Lucide Icons, Drag & Drop HTML5 API."),
                ("Backend REST API:", "Express 5, Node.js, Custom Middleware (Auth, RBAC, Multi-Hospital Tenant Guard, Rate Limiters)."),
                ("PQC Cryptographic Engine (@hms/crypto):", "Module-Lattice KEM (ML-KEM-768), Module-Lattice DSA (ML-DSA-65), AES-256-GCM, Argon2id."),
                ("Public Verification Engine (/verify):", "Browser drag-and-drop PDF validator; parses document hashes & verifies ML-DSA signatures."),
                ("Database Architecture (Prisma ORM & SQLite):", "Relational persistence with strict multi-hospital schema:"),
                ("  • Identity & Profiles:", "User (email, argon2 hash), PatientProfile, DoctorProfile, AdminProfile."),
                ("  • Multi-Hospital Registry:", "Hospital (code, branding, contacts), Department, HospitalMembership."),
                ("  • Clinical Records:", "Appointment, MedicalReport (status, primaryDiagnosis, pdfUrl), InterHospitalTransfer."),
                ("  • Cryptographic Registry:", "CryptographicKey (algorithm, status, purpose), ReportSignature (signatureBytes), AuditLog.")
            ], base_size=12)

    # ==========================================
    # SLIDE 13: EXPERIMENTAL RESULTS (Old Slide 13)
    # ==========================================
    s13 = prs.slides[12]
    set_title(s13, "Experimental Results")
    update_footer(s13, 15) # Will become slide 15
    for sh in s13.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Cryptographic Benchmark Performance", ""),
                ("ML-KEM-768 Key Generation:", "0.42 ms (Public Key: 1,184 B, Private Key: 2,400 B)."),
                ("ML-KEM-768 Encapsulation:", "0.58 ms (Ciphertext: 1,088 B, Shared Secret: 32 B)."),
                ("ML-KEM-768 Decapsulation:", "0.61 ms (Exact matching 256-bit shared key recovered)."),
                ("AES-256-GCM Encryption:", ">450 MB/s throughput; sub-millisecond PHI payload encryption."),
                ("ML-DSA-65 Signature Generation:", "1.85 ms (Signature Size: 3,309 B, Public Key: 1,952 B)."),
                ("ML-DSA-65 Verification:", "0.72 ms (Sub-millisecond verification check)."),
                ("Report Tamper Detection Validation", ""),
                ("Authentic PDF Test:", "Original signed PDF produces valid signature check -> STATUS: AUTHENTIC."),
                ("Single-Character Tampering Test:", "Modifying 1 byte in the PDF alters SHA-256 hash -> STATUS: TAMPERED."),
                ("Key Revocation Test:", "Revoking key flags document -> STATUS: KEY_REVOKED_POST_SIGNING.")
            ], base_size=11.2)

    # ==========================================
    # SLIDE 14: SECURITY ANALYSIS (TABLE) (Old Slide 14)
    # ==========================================
    s14 = prs.slides[13]
    set_title(s14, "Security Analysis")
    update_footer(s14, 16) # Will become slide 16
    for sh in s14.shapes:
        if sh.has_table:
            table = sh.table
            sec_data = [
                ['Security Requirement', 'Implemented Technique', 'Standard / Benchmark', 'Vulnerability Addressed'],
                ['Confidentiality', 'AES-256-GCM', 'NIST SP 800-38D', 'Prevents plaintext exposure of medical records'],
                ['Post-Quantum Key Exchange', 'ML-KEM-768', 'NIST FIPS 203', 'Resists Shor\'s algorithm quantum key extraction'],
                ['Document Integrity', 'SHA-256 Hashing', 'NIST FIPS 180-4', 'Detects any single-byte unauthorized alteration'],
                ['Digital Signature', 'ML-DSA-65', 'NIST FIPS 204', 'Prevents quantum forgery of doctor/hospital reports'],
                ['User Authentication', 'Argon2id + JWT', 'RFC 9106', 'Resists GPU & ASIC brute-force password cracking'],
                ['Access Authorization', 'RBAC + Tenant Isolation', 'Least Privilege', 'Prevents cross-hospital unauthorized data leakage'],
                ['Auditability & Non-Repudiation', 'Immutable Audit Logs', 'HIPAA Security Rule', 'Logs actor, action, timestamp, and IP address'],
                ['Public Tamper Detection', 'Drag-and-Drop /verify', 'Zero-Setup Verification', 'Provides client-side proof of report integrity']
            ]
            
            sh.top = Inches(1.35)
            sh.height = Inches(4.7)

            for r_idx, row in enumerate(table.rows):
                if r_idx < len(sec_data):
                    row.cells[0].text = sec_data[r_idx][0]
                    if r_idx == 0:
                        row.cells[1].text = "Implemented Technique & Standard (Vulnerability Addressed)"
                    else:
                        row.cells[1].text = f"{sec_data[r_idx][1]} ({sec_data[r_idx][2]}) — {sec_data[r_idx][3]}"

            for r_idx, row in enumerate(table.rows):
                for c_idx, cell in enumerate(row.cells):
                    cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                    cell.margin_top = Inches(0.03)
                    cell.margin_bottom = Inches(0.03)
                    p = cell.text_frame.paragraphs[0]
                    p.alignment = PP_ALIGN.CENTER if r_idx == 0 else PP_ALIGN.LEFT
                    if r_idx == 0:
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = DARK_BLUE
                        p.runs[0].font.bold = True
                        p.runs[0].font.color.rgb = WHITE
                        p.runs[0].font.size = Pt(11)
                    else:
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = RGBColor(255, 255, 255) if r_idx % 2 == 1 else RGBColor(241, 245, 249)
                        p.runs[0].font.size = Pt(9.5)
                        p.runs[0].font.color.rgb = TEXT_DARK if c_idx == 0 else SLATE
                        if c_idx == 0:
                            p.runs[0].font.bold = True

    # ==========================================
    # SLIDE 15: CONCLUSION (Old Slide 15)
    # ==========================================
    s15 = prs.slides[14]
    set_title(s15, "Conclusion")
    update_footer(s15, 17) # Will become slide 17
    for sh in s15.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Operational Post-Quantum HMS Deployment:", "Successfully engineered and demonstrated a production-grade multi-hospital management platform embedding live post-quantum cryptographic primitives."),
                ("Dual NIST Standards Implemented:", "Integrated NIST FIPS 203 (ML-KEM-768) for key establishment and NIST FIPS 204 (ML-DSA-65) for digital document signing with sub-millisecond execution times."),
                ("Multi-Hospital Tenant Isolation:", "Enabled multi-tenant isolation, distinct hospital branding (Apollo, City Care, Sunrise, LifeLine), independent signing keys, and patient-consented transfers."),
                ("Streamlined Role-Based Portals:", "Delivered secure, interactive portals for Patients, Doctors, Hospital Admins, and Super Admins."),
                ("Client-Side Public Tamper Detection:", "Empowered patients and third parties with instant drag-and-drop verification of medical report authenticity at `/verify`."),
                ("Production-Ready Foundation:", "The platform provides a scalable, quantum-secure architecture ready for modern healthcare networks.")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 16: FUTURE DIRECTIONS (Old Slide 16)
    # ==========================================
    s16 = prs.slides[15]
    set_title(s16, "Future Directions")
    update_footer(s16, 18) # Will become slide 18
    for sh in s16.shapes:
        if sh.has_text_frame and "Content" in sh.name:
            populate_clean_bullets(sh, [
                ("Hardware Security Module (HSM) Integration:", "Migrate hospital private keys from software key stores to quantum-hardened Hardware Security Modules and Trusted Execution Environments (TEEs)."),
                ("Decentralized Multi-Hospital Federation:", "Incorporate Decentralized Identifiers (DIDs) and Verifiable Credentials for trustless cross-institutional patient record exchange."),
                ("Mobile Patient Healthcare Wallet:", "Develop native Android and iOS mobile applications supporting offline encrypted report storage and post-quantum QR-code verification."),
                ("Zero-Knowledge Proofs (ZKP) for Clinical Data:", "Enable selective disclosure of medical qualifications (e.g. vaccination or eligibility) without exposing sensitive clinical diagnoses."),
                ("Integration with National Health Networks:", "Align data formats and consent lifecycles with national digital health standards (such as ABDM and HL7 FHIR).")
            ], base_size=13.5)

    # ==========================================
    # SLIDE 17: THANK YOU (Old Slide 17)
    # ==========================================
    s17 = prs.slides[16]
    update_footer(s17, 19) # Will become slide 19
    for sh in s17.shapes:
        if sh.has_text_frame and sh.text_frame.text.strip() == "..":
            sh.text_frame.clear()

    # ==========================================================
    # DUPLICATE SLIDE 3 TO CREATE ARCHITECTURE & UML SLIDES
    # (Preserves the exact master layout and uncropped IIIT logo!)
    # ==========================================================
    # Helper to duplicate a slide by copying its element
    def duplicate_slide(src_slide):
        xml_bytes = src_slide._element.xml
        # We append a copy of the slide element to the presentation
        new_slide = prs.slides.add_slide(src_slide.slide_layout)
        # Clear default shapes on new_slide
        for sh in list(new_slide.shapes):
            new_slide.shapes._spTree.remove(sh._element)
        # Copy shapes from src_slide
        for sh in src_slide.shapes:
            new_slide.shapes._spTree.append(copy.deepcopy(sh._element))
        return new_slide

    # Slide 12: System Architecture Diagram
    slide_arch = duplicate_slide(s3)
    set_title(slide_arch, "System Architecture Diagram")
    # Remove old content body shape
    for sh in list(slide_arch.shapes):
        if "Content" in sh.name:
            slide_arch.shapes._spTree.remove(sh._element)
    update_footer(slide_arch, 12)
    slide_arch.shapes.add_picture(arch_img_path, Inches(0.7), Inches(1.28), Inches(11.8), Inches(5.12))

    # Slide 13: UML Sequence Diagram
    slide_uml = duplicate_slide(s3)
    set_title(slide_uml, "UML Sequence Diagram: Report Lifecycle")
    for sh in list(slide_uml.shapes):
        if "Content" in sh.name:
            slide_uml.shapes._spTree.remove(sh._element)
    update_footer(slide_uml, 13)
    slide_uml.shapes.add_picture(uml_img_path, Inches(0.7), Inches(1.28), Inches(11.8), Inches(5.12))

    # Reorder slides so Slide 12 (Arch) and Slide 13 (UML) sit right after Slide 11
    sldIdLst = prs.slides._sldIdLst
    arch_elem = sldIdLst[17]
    sldIdLst.insert(11, arch_elem) # Insert at 12th position (index 11)
    uml_elem = sldIdLst[18]
    sldIdLst.insert(12, uml_elem)  # Insert at 13th position (index 12)

    # Save finalized presentation
    prs.save(output_path)
    print(f"Successfully generated {output_path} with 19 slides in perfect order!")

if __name__ == '__main__':
    build_presentation()
