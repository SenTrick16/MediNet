import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches

def create_architecture_diagram():
    # 16:9 ratio, high-res
    fig, ax = plt.subplots(figsize=(12.0, 5.2), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#ffffff')
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    # 4 Main Architectural Tiers (Horizontal layers)
    layers = [
        {"y": 75, "h": 22, "title": "TIER 1: PRESENTATION & CLIENT PORTAL LAYER (Next.js 15 / React 19 / Tailwind)", 
         "bg": "#f0fdf4", "border": "#16a34a"},
        {"y": 50, "h": 22, "title": "TIER 2: API GATEWAY, RBAC & MULTI-TENANCY CONTROLLER (Express 5 / Node.js)", 
         "bg": "#eff6ff", "border": "#2563eb"},
        {"y": 25, "h": 22, "title": "TIER 3: POST-QUANTUM CRYPTOGRAPHIC ENGINE (@hms/crypto)", 
         "bg": "#faf5ff", "border": "#9333ea"},
        {"y": 0, "h": 22, "title": "TIER 4: MULTI-HOSPITAL DATA PERSISTENCE & KEY REPOSITORY (Prisma ORM / SQLite)", 
         "bg": "#f8fafc", "border": "#475569"}
    ]

    for layer in layers:
        # Tier Outer Box
        rect = patches.FancyBboxPatch((1.5, layer["y"]), 97, layer["h"],
                                      boxstyle="round,pad=0.5,rounding_size=1.2",
                                      facecolor=layer["bg"], edgecolor=layer["border"], linewidth=1.8)
        ax.add_patch(rect)
        # Tier Title Label
        ax.text(3.5, layer["y"] + layer["h"] - 3.2, layer["title"], 
                fontsize=10.5, fontweight='bold', color=layer["border"], ha='left', va='center', fontfamily='sans-serif')

    # --- TIER 1 COMPONENTS ---
    t1_boxes = [
        {"x": 3.5, "w": 17.5, "title": "Patient Portal", "sub": "• Doctor Appointments\n• Download Signed Reports\n• Transfer Consents", "color": "#059669"},
        {"x": 22.8, "w": 17.5, "title": "Doctor Portal", "sub": "• Daily Consultation Queue\n• Clinical Diagnosis Drafts\n• Submit to Admin", "color": "#0284c7"},
        {"x": 42.1, "w": 18.0, "title": "Hospital Admin Portal", "sub": "• Clinical Review Dashboard\n• ML-DSA-65 PDF Signing\n• Doctor Rostering", "color": "#7c3aed"},
        {"x": 62.0, "w": 17.5, "title": "Super Admin Portal", "sub": "• Multi-Hospital Governance\n• PQC Key Lifecycle/Rotate\n• System-Wide Audit Logs", "color": "#d97706"},
        {"x": 81.3, "w": 15.5, "title": "Public Verify (/verify)", "sub": "• Drag & Drop PDF Verify\n• Client-Side Hash Check\n• Instant Authenticity", "color": "#dc2626"}
    ]
    for b in t1_boxes:
        r = patches.FancyBboxPatch((b["x"], 76.5), b["w"], 15, boxstyle="round,pad=0.4,rounding_size=0.8",
                                  facecolor='#ffffff', edgecolor=b["color"], linewidth=1.4)
        ax.add_patch(r)
        ax.text(b["x"] + b["w"]/2, 88.5, b["title"], fontsize=9.2, fontweight='bold', color=b["color"], ha='center')
        ax.text(b["x"] + b["w"]/2, 82.2, b["sub"], fontsize=7.8, color='#334155', ha='center', va='center', linespacing=1.25)

    # --- TIER 2 COMPONENTS ---
    t2_boxes = [
        {"x": 3.5, "w": 22.5, "title": "Authentication & Session", "sub": "• Argon2id Password Hashing (RFC 9106)\n• Cryptographically Scoped JWT Tokens\n• Brute-Force Rate Limiting", "color": "#1d4ed8"},
        {"x": 28.0, "w": 22.5, "title": "RBAC & Tenant Isolation", "sub": "• Multi-Tenant Hospital Boundary Guards\n• Scoped Roles (Patient/Dr/Admin)\n• Cross-Hospital Leakage Prevention", "color": "#1d4ed8"},
        {"x": 52.5, "w": 22.5, "title": "Clinical Workflow Controller", "sub": "• Appointment Lifecycle & Auto-Expire\n• Report State Machine (Draft->Sign)\n• PDF Hospital Template Resolver", "color": "#1d4ed8"},
        {"x": 77.0, "w": 20.0, "title": "Inter-Hospital Transfer", "sub": "• Patient-Consent Token Validation\n• Transfer Scope & Expiration\n• Encrypted Dispatch Protocol", "color": "#1d4ed8"}
    ]
    for b in t2_boxes:
        r = patches.FancyBboxPatch((b["x"], 51.5), b["w"], 15, boxstyle="round,pad=0.4,rounding_size=0.8",
                                  facecolor='#ffffff', edgecolor=b["color"], linewidth=1.4)
        ax.add_patch(r)
        ax.text(b["x"] + b["w"]/2, 63.5, b["title"], fontsize=9.2, fontweight='bold', color=b["color"], ha='center')
        ax.text(b["x"] + b["w"]/2, 57.2, b["sub"], fontsize=7.8, color='#334155', ha='center', va='center', linespacing=1.25)

    # --- TIER 3 COMPONENTS ---
    t3_boxes = [
        {"x": 3.5, "w": 22.5, "title": "ML-KEM-768 (NIST FIPS 203)", "sub": "• Module-Lattice Key Encapsulation\n• Quantum Key Establishment (0.58 ms)\n• 256-bit High-Entropy Shared KEK", "color": "#7e22ce"},
        {"x": 28.0, "w": 22.5, "title": "AES-256-GCM Encryption", "sub": "• Authenticated Symmetric Encryption\n• Encrypts Demographic PHI & Records\n• 128-bit Authentication Tag & IV", "color": "#7e22ce"},
        {"x": 52.5, "w": 22.5, "title": "ML-DSA-65 (NIST FIPS 204)", "sub": "• Module-Lattice Digital Signatures\n• Signs SHA-256 Medical Report Hashes\n• 3,309 Byte Post-Quantum Signatures", "color": "#7e22ce"},
        {"x": 77.0, "w": 20.0, "title": "PQC Key Lifecycle Manager", "sub": "• Hospital-Scoped Signing Keys\n• Key Rotation & Purpose Scoping\n• Real-Time Revocation Tracking", "color": "#7e22ce"}
    ]
    for b in t3_boxes:
        r = patches.FancyBboxPatch((b["x"], 26.5), b["w"], 15, boxstyle="round,pad=0.4,rounding_size=0.8",
                                  facecolor='#ffffff', edgecolor=b["color"], linewidth=1.4)
        ax.add_patch(r)
        ax.text(b["x"] + b["w"]/2, 38.5, b["title"], fontsize=9.2, fontweight='bold', color=b["color"], ha='center')
        ax.text(b["x"] + b["w"]/2, 32.2, b["sub"], fontsize=7.8, color='#334155', ha='center', va='center', linespacing=1.25)

    # --- TIER 4 COMPONENTS ---
    t4_boxes = [
        {"x": 3.5, "w": 22.5, "title": "Multi-Hospital Registry", "sub": "• Apollo Hospital (ADH-002)\n• City Care Hospital (CCH-001)\n• Sunrise (SMC-003), LifeLine (LLH-004)", "color": "#334155"},
        {"x": 28.0, "w": 22.5, "title": "Identity & Medical Records", "sub": "• User Credentials (Argon2id Hash)\n• Patient, Doctor & Admin Profiles\n• Appointments & Medical History", "color": "#334155"},
        {"x": 52.5, "w": 22.5, "title": "Certified Reports & Signatures", "sub": "• Approved Reports with pdfUrl Base64\n• Cryptographic SHA-256 Hashes\n• ML-DSA-65 Signature Records", "color": "#334155"},
        {"x": 77.0, "w": 20.0, "title": "Cryptographic Key Store & Audit", "sub": "• Hospital Active Signing/Enc Keys\n• Master KEK & Key Metadata\n• Immutable AuditLog Audit Trail", "color": "#334155"}
    ]
    for b in t4_boxes:
        r = patches.FancyBboxPatch((b["x"], 1.5), b["w"], 15, boxstyle="round,pad=0.4,rounding_size=0.8",
                                  facecolor='#ffffff', edgecolor=b["color"], linewidth=1.4)
        ax.add_patch(r)
        ax.text(b["x"] + b["w"]/2, 13.5, b["title"], fontsize=9.2, fontweight='bold', color=b["color"], ha='center')
        ax.text(b["x"] + b["w"]/2, 7.2, b["sub"], fontsize=7.8, color='#334155', ha='center', va='center', linespacing=1.25)

    plt.tight_layout()
    plt.savefig(r'scratch\system_architecture_diagram.png', dpi=300, bbox_inches='tight')
    plt.close()
    print("Saved clean scratch/system_architecture_diagram.png")

def create_uml_sequence_diagram():
    fig, ax = plt.subplots(figsize=(12.0, 5.2), dpi=300)
    fig.patch.set_facecolor('#ffffff')
    ax.set_facecolor('#ffffff')
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    # Lifeline Actors
    lifelines = [
        {"x": 9, "name": "Doctor (Physician)", "color": "#0284c7"},
        {"x": 29, "name": "Hospital Admin", "color": "#7c3aed"},
        {"x": 50, "name": "Backend API Server", "color": "#2563eb"},
        {"x": 71, "name": "PQC Engine (@hms/crypto)", "color": "#9333ea"},
        {"x": 91, "name": "Public Verifier", "color": "#059669"}
    ]

    for l in lifelines:
        # Header Box
        rect = patches.FancyBboxPatch((l["x"] - 7.5, 88), 15, 9, boxstyle="round,pad=0.3,rounding_size=0.8",
                                      facecolor=l["color"], edgecolor='none')
        ax.add_patch(rect)
        ax.text(l["x"], 92.5, l["name"], fontsize=9.5, fontweight='bold', color='#ffffff', ha='center', va='center')
        # Dashed lifeline
        ax.plot([l["x"], l["x"]], [3, 88], color='#cbd5e1', linestyle='--', linewidth=1.6, zorder=1)

    steps = [
        {"from": 9, "to": 50, "y": 81, "text": "1. POST /draft (Diagnosis, Prescription, Symptoms)", "color": "#0284c7", "dashed": False},
        {"from": 50, "to": 9, "y": 75, "text": "2. Draft Saved (Status: DRAFT)", "color": "#64748b", "dashed": True},
        {"from": 9, "to": 50, "y": 68, "text": "3. PUT /reports/:id (submit=true -> PENDING_ADMIN_REVIEW)", "color": "#0284c7", "dashed": False},
        {"from": 50, "to": 29, "y": 62, "text": "4. Notify Hospital Admin: Report Pending Clinical Review", "color": "#7c3aed", "dashed": False},
        {"from": 29, "to": 50, "y": 55, "text": "5. POST /reports/:id/sign (Admin Review & Approval)", "color": "#7c3aed", "dashed": False},
        {"from": 50, "to": 71, "y": 48, "text": "6. Request PDF Generation with Hospital Branding Template", "color": "#2563eb", "dashed": False},
        {"from": 71, "to": 71, "y": 41, "text": "7. Generate PDF -> SHA-256 Digest -> ML-DSA-65 Sign (Hospital Private Key)", "color": "#9333ea", "self": True},
        {"from": 71, "to": 50, "y": 34, "text": "8. Return Signed PDF (Base64), Signature Bytes & Hash", "color": "#64748b", "dashed": True},
        {"from": 50, "to": 50, "y": 27, "text": "9. Persist Report, Document Hash & AuditLog (Status: APPROVED)", "color": "#2563eb", "self": True},
        {"from": 50, "to": 29, "y": 21, "text": "10. Report Approved & Certified", "color": "#16a34a", "dashed": True},
        {"from": 91, "to": 50, "y": 14, "text": "11. Drag & Drop PDF to /verify (Public Verification)", "color": "#059669", "dashed": False},
        {"from": 50, "to": 71, "y": 8, "text": "12. Verify SHA-256 Hash with Hospital ML-DSA Public Key", "color": "#2563eb", "dashed": False},
        {"from": 71, "to": 91, "y": 2.5, "text": "13. Result: AUTHENTIC / VALID (or TAMPERED if modified)", "color": "#16a34a", "dashed": True}
    ]

    for s in steps:
        if s.get("self"):
            x = s["from"]
            y = s["y"]
            ax.plot([x, x + 3.5, x + 3.5, x], [y + 1.8, y + 1.8, y - 1.8, y - 1.8], color=s["color"], linewidth=1.6)
            ax.annotate('', xy=(x, y - 1.8), xytext=(x + 1.5, y - 1.8), 
                        arrowprops=dict(facecolor=s["color"], edgecolor=s["color"], width=1, headwidth=5, headlength=5))
            ax.text(x + 4.5, y, s["text"], fontsize=8.2, fontweight='bold', color=s["color"], va='center')
        else:
            x1, x2, y = s["from"], s["to"], s["y"]
            ls = '--' if s.get("dashed") else '-'
            ax.plot([x1, x2], [y, y], color=s["color"], linestyle=ls, linewidth=1.6)
            head_dir = 1 if x2 > x1 else -1
            ax.annotate('', xy=(x2, y), xytext=(x2 - head_dir * 1.5, y),
                        arrowprops=dict(facecolor=s["color"], edgecolor=s["color"], width=1, headwidth=5, headlength=5))
            mid_x = (x1 + x2) / 2
            ax.text(mid_x, y + 1.4, s["text"], fontsize=8.2, fontweight='bold', color=s["color"], ha='center', va='bottom')

    plt.tight_layout()
    plt.savefig(r'scratch\uml_sequence_diagram.png', dpi=300, bbox_inches='tight')
    plt.close()
    print("Saved clean scratch/uml_sequence_diagram.png")

if __name__ == '__main__':
    create_architecture_diagram()
    create_uml_sequence_diagram()
