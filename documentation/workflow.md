# Collective Order Reconciliation Workflow

1. **Order Creation & CSV Import (`OrdersAndTraceabilityModule`)**
   - Group Representative or Admin creates a collective order (e.g., `HS-024`, 200 boxes, ₹20,000 agreed value) and associates participating members.
2. **Voice or Form Contribution Recording (`VoiceAssistantDrawer` / `OrdersAndTraceabilityModule`)**
   - Members or representatives record produced quantities or expenses in Hindi, Marathi, Hinglish, or English.
   - Unclear or missing amounts prompt clarification (`needsClarification: true`) and never auto-guess numbers.
   - Entries support idempotency keys (`409` duplicate protection) and offline queuing.
3. **Member Confirmation & Production Traceability**
   - Members confirm or dispute recorded entries (`MemberConfirmation`).
   - Representatives record produced vs accepted vs rejected vs delivered units (`OrderItemTraceability`).
4. **Expenses, Receipts & Assistive OCR (`ExpensesEvidenceModule`)**
   - Receipts are uploaded and parsed via Gemini OCR (assistive only) and compared deterministically against entered amounts.
5. **Discrepancy Centre & Immutable Corrections (`DiscrepancyCorrectionModule`)**
   - Mismatches, missing receipts, duplicate candidates, quantity differences, and member disputes surface for clarification and authorized resolution.
   - Corrections write immutable `CorrectionRecord` and `AuditLogEntry` records instead of silently overwriting history.
6. **Settlement Simulator, Approval, Payments & Order Closure Passport (`SettlementPassportModule`)**
   - Treasurer simulates `equal`, `quantity_based`, `contribution_based`, and `custom_weighted` splits.
   - Representative & Treasurer approve the final settlement, record UPI/bank/cash payments, answer member settlement questions via voice, and download the **Digital Order Closure Passport (PDF)**.
