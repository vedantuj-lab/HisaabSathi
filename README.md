# HisaabSaathi

**Every Contribution Counts. Every Transaction Is Accounted For.**

HisaabSaathi is a voice-first, evidence-based financial reconciliation web application designed for women-led Self-Help Groups (SHGs) and Producer Groups (PGs) across India. It complements existing SHG lending, savings, and bookkeeping platforms by closing the collective-order reconciliation gap between production, expense verification, discrepancy resolution, member-confirmed settlements, and audit-ready order closure.

## Key Capabilities

- **Four Role-Based Workspaces**: Dedicated interfaces and backend-enforced permissions for **Administrator**, **Treasurer**, **Group Representative**, and **Member**.
- **Voice-First Multilingual Entry & Readback**: Capture contributions and expenses or query pending payouts in Hindi, Marathi, Hinglish, and English with explicit confirmation readback (never guessing unclear amounts) and offline outbox queuing.
- **Evidence-Linked Expenses & Assistive OCR**: Upload bills/receipts, extract key fields via Gemini OCR (assistive only), and run deterministic matching (`matched`, `mismatch`, `missing_evidence`, `duplicate_candidate`).
- **Discrepancy Centre & Immutable Correction History**: Track mismatches, missing receipts, duplicate candidates, disputed member entries, and quantity variances with clear resolution logs.
- **Deterministic Settlement Engine & What-If Simulator**: Compare `equal`, `quantity_based`, `contribution_based`, and `custom_weighted` splits using integer-paise arithmetic before final approval.
- **Digital Order Closure Passport (PDF)**: Export an audit-ready PDF summary for closed or reconciled collective orders.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, jsPDF
- **Backend**: Node.js + Express (`server.ts`), HMAC-SHA256 Bearer RBAC
- **Database & Auth**: Firebase Authentication + Cloud Firestore (`firestore.rules` deployed)
- **AI / Speech Integration**: Server-side `@google/genai` (`gemini-4-hydrogen`) for intent parsing, assistive OCR, and grounded settlement explanations; Web Speech API + optional BHASHINI configuration (`BHASHINI_*` env vars)

## Getting Started

### Option 1: Docker (One-Command Startup)

Starts the full production build on `http://localhost:3000` with **no secret keys required**:

```bash
docker compose up --build
```

### Option 2: Local Node.js

1. Install dependencies: `npm install`
2. (Optional) Copy `.env.example` to `.env` if you want to enable Gemini AI OCR/TTS (`GEMINI_API_KEY`) or `BHASHINI_*`. The app starts and runs full reconciliation, deterministic multilingual voice NLU, role-based workspaces, and PDF exports even with no API keys configured.
3. Start server on port 3000: `npm run dev`
4. Run unit & security rule checks:
   - `npx tsx tests/reconciliation.test.ts`
   - `npx tsx tests/voiceAssistant.test.ts`
   - `npx tsx firestore.rules.test.ts`
