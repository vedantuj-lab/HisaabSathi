# HisaabSaathi Security Specification & Data Invariants

## 1. Data Invariants
1. A user profile cannot assign itself `admin` privileges unless authenticated as the bootstrapped admin email (`vedantuj@gmail.com` with `email_verified == true`) or written by an existing admin.
2. PII (`email`, `phone`, `upiHandle`) is isolated in `/users/{userId}/private/{docId}` and readable/writable only by the owning user or verified admin.
3. Every order subcollection document (`contributions`, `expenses`, `evidence`, `matches`, `discrepancies`, `corrections`, `approvals`, `settlements`, `payments`) requires the parent `/orders/{orderId}` document to exist and belong to the caller's ownership/admin scope.
4. `corrections` and `auditLogs` are append-only: updates and deletes are strictly denied so financial audit trails cannot be silently overwritten.
5. Closed orders (`reconciliationStatus == 'closed'`) lock financial sub-records against further client updates (unless overridden by verified admin).
6. Document IDs are strictly validated against `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` characters.
7. All `createdAt` and `updatedAt` timestamps on Firestore writes are enforced to equal `request.time`.

## 2. "Dirty Dozen" Attack Payloads Blocked by Security Rules
1. **Self-Privilege Escalation**: Creating `/users/{uid}` with `role: "admin"` from a non-admin account -> `PERMISSION_DENIED`.
2. **Ghost Field Injection (Shadow Update)**: Updating `/orders/{id}` with `{ reconciliationStatus: "closed", secretBackdoor: true }` -> `PERMISSION_DENIED` (`hasOnly` check fails).
3. **Unverified Email Spoof**: Accessing `/orders/{id}` with `email: "vedantuj@gmail.com"` when `email_verified: false` -> `PERMISSION_DENIED`.
4. **PII Cross-Read**: Reading `/users/{otherUid}/private/info` by another authenticated member -> `PERMISSION_DENIED`.
5. **Orphaned Expense Creation**: Creating `/orders/nonexistent_order/expenses/exp_1` -> `PERMISSION_DENIED` (`exists()` parent gate fails).
6. **Silent Audit Tampering**: Calling `update` or `delete` on `/auditLogs/{logId}` or `/orders/{id}/corrections/{cId}` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/orders/<2000-char-id>` -> `PERMISSION_DENIED` (`isValidId` fails).
8. **Type Poisoning on Expense Amount**: Writing `{ amount: "not-a-number" }` or negative amount `-500` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Writing `{ createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Blanket Collection Scraping**: Listing `/orders` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED`.
11. **Member Modifying Another Member's Settlement**: Updating `/orders/{id}/settlements/{sId}` from a non-owner/non-admin account -> `PERMISSION_DENIED`.
12. **Mutating a Closed Order**: Updating an expense inside an order where `reconciliationStatus == 'closed'` -> `PERMISSION_DENIED`.
