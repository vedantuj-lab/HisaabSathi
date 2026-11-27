# Testing & Verification Guide

## Automated Verification Suites

1. **Deterministic Reconciliation & Evidence Matching (`tests/reconciliation.test.ts`)**
   - Command: `npx tsx tests/reconciliation.test.ts`
   - Verifies:
     - `HS-024` formula: ₹20,000 revenue − ₹8,000 verified expenses = ₹12,000 distributable across all 4 allocation methods.
     - Exclusion of unverified and disputed expenses from distributable deductions.
     - Negative net settlement flagging when verified expenses exceed revenue.
     - Deterministic detection of `matched`, `mismatch`, `missing_evidence`, and `duplicate_candidate` states.

2. **Firestore Security Rules Structural Suite (`firestore.rules.test.ts`)**
   - Command: `npx tsx firestore.rules.test.ts`
   - Verifies deny-by-default rules, strict role checks, and `/users/{userId}/private/{docId}` isolation.

3. **TypeScript Build & Linting**
   - Commands: `npm run build` and `npm run lint`

4. **API & RBAC Smoke Verification**
   - Start server (`npm run dev`), log in as Member Priya (`POST /api/auth/login`), verify `GET /api/members/mem_neha/private` returns `403 Forbidden`, and verify `POST /api/reconciliation/simulate` for Treasurer returns deterministic HS-024 totals (`12000`).
