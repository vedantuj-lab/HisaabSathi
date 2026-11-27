# HisaabSaathi Architecture

## Overview

HisaabSaathi separates **AI-assisted comprehension** from **deterministic financial accounting** and **backend-enforced role isolation**:

1. **Client SPA (`src/`)**:
   - Opens on the public `LandingPage` with an interactive public voice simulation.
   - Navigates to `RoleLoginPage` supporting Google Firebase Auth (`signInWithPopup`) and Local Prototype Role Sessions.
   - Loads `WorkspaceShell` tailored to the authenticated user's role (`admin`, `treasurer`, `representative`, `member`), with an always-available `VoiceAssistantDrawer` and local offline outbox (`localStorage`).

2. **Express API & RBAC Layer (`server.ts`)**:
   - Serves Vite dev middleware / static assets on port `3000`.
   - Issues HMAC-SHA256 signed Bearer tokens and validates role authorization (`requireAuth`, `requireRoles`) on every `/api/*` endpoint.
   - Filters member views via `filterStateForSession()` and protects `/api/members/:memberId/private` so members can never inspect other members' phone numbers, UPI handles, or settlements.
   - Keeps `GEMINI_API_KEY` and any optional `BHASHINI_*` keys strictly on the server.

3. **Deterministic Accounting & Matching (`src/reconciliation/`)**:
   - `engine.ts`: Converts amounts to integer paise (`Math.round(rupees * 100)`), enforces `Distributable = Revenue Received - Verified Expenses - Approved Deductions`, excludes unverified/disputed bills, and reconciles rounding paise transparently.
   - `matching.ts`: Classifies expenses deterministically against linked evidence and sibling records (`matched`, `mismatch`, `missing_evidence`, `duplicate_candidate`, `awaiting_review`, `unmatched`).

4. **Database & Security Rules (`firebase-blueprint.json`, `firestore.rules`)**:
   - Models all 20 domain entities with owner-scoped `/users/{userId}/private/{docId}` isolation and strict server-side role/field validation.
