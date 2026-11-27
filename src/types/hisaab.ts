export type UserRole = 'admin' | 'treasurer' | 'representative' | 'member';

export type AllocationMethod =
  | 'equal'
  | 'quantity_based'
  | 'contribution_based'
  | 'custom_weighted';

export type VoiceLanguage = 'hi-IN' | 'mr-IN' | 'en-IN' | 'hinglish';

export interface AuthSession {
  token: string;
  role: UserRole;
  userId: string;
  displayName: string;
  email?: string;
  memberId?: string;
  groupId: string;
  authMode: 'firebase_google' | 'local_prototype';
}

export interface ProducerGroup {
  id: string;
  name: string;
  location: string;
  registrationCode: string;
  createdAt: string;
  isDemo: boolean;
}

export interface GroupMember {
  id: string;
  groupId: string;
  name: string;
  role: UserRole;
  phone: string;
  upiHandle: string;
  preferredLanguage: VoiceLanguage;
  status: 'active' | 'inactive';
}

export interface OrderItemTraceability {
  id: string;
  orderId: string;
  itemName: string;
  requiredQty: number;
  producedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  deliveredQty: number;
  unit: string;
  notes?: string;
}

export interface CollectiveOrder {
  id: string;
  orderCode: string;
  groupId: string;
  productName: string;
  customerRef: string;
  orderDate: string;
  deliveryDate: string;
  requiredQuantity: number;
  unit: string;
  agreedOrderValue: number;
  revenueReceived: number;
  deliveryStatus: 'pending' | 'in_production' | 'delivered' | 'partial';
  reconciliationStatus: 'open' | 'in_review' | 'reconciled' | 'closed';
  approvedAllocationRule?: AllocationMethod;
  associatedMemberIds: string[];
  isDemo: boolean;
}

export interface MemberContribution {
  id: string;
  orderId: string;
  memberId: string;
  memberName: string;
  contributionType: 'production' | 'raw_material' | 'cash_advance' | 'packaging_labor';
  quantity: number;
  unit: string;
  financialValue: number;
  date: string;
  voiceTranscript?: string;
  confirmationStatus: 'pending' | 'confirmed' | 'disputed' | 'corrected';
  idempotencyKey?: string;
  pendingOfflineSync?: boolean;
}

export interface MemberConfirmation {
  id: string;
  orderId: string;
  contributionId: string;
  memberId: string;
  memberName: string;
  originalValue: string;
  response: 'confirmed' | 'disputed' | 'correction_requested';
  proposedCorrection?: string;
  reviewStatus: 'pending' | 'accepted' | 'rejected';
  authorizedDecisionBy?: string;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  orderId: string;
  memberId: string;
  memberName: string;
  category: 'raw_materials' | 'packaging' | 'transportation' | 'other_approved';
  amount: number;
  spokenAmount?: number;
  date: string;
  paymentMethod: 'upi' | 'cash' | 'bank_transfer';
  transactionRef?: string;
  explanation: string;
  verificationStatus: 'verified' | 'unverified' | 'disputed' | 'duplicate_flagged';
  idempotencyKey?: string;
  pendingOfflineSync?: boolean;
}

export interface EvidenceRecord {
  id: string;
  orderId: string;
  expenseId: string;
  fileName: string;
  mimeType: string;
  uploadedAt: string;
  ocrExtractedAmount?: number;
  ocrVendor?: string;
  ocrDate?: string;
  ocrReference?: string;
  previewDataUrl?: string;
}

export type MatchStatus =
  | 'matched'
  | 'unmatched'
  | 'mismatch'
  | 'duplicate_candidate'
  | 'missing_evidence'
  | 'awaiting_review';

export interface TransactionMatch {
  id: string;
  orderId: string;
  expenseId: string;
  matchStatus: MatchStatus;
  varianceAmount: number;
  notes: string;
  updatedAt: string;
}

export interface DiscrepancyRecord {
  id: string;
  orderId: string;
  memberId?: string;
  memberName?: string;
  expenseId?: string;
  contributionId?: string;
  type:
    | 'amount_mismatch'
    | 'missing_receipt'
    | 'duplicate_candidate'
    | 'quantity_difference'
    | 'member_dispute'
    | 'incomplete_payment';
  severity: 'low' | 'medium' | 'high';
  description: string;
  status: 'open' | 'clarification_submitted' | 'resolved' | 'dismissed';
  clarificationNote?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CorrectionRecord {
  id: string;
  orderId: string;
  recordType: 'expense' | 'contribution' | 'order_quantity';
  recordId: string;
  oldValue: string;
  newValue: string;
  reason: string;
  requestedBy: string;
  approvedBy: string;
  supportingEvidenceRef?: string;
  createdAt: string;
}

export interface ApprovalRecord {
  id: string;
  orderId: string;
  approvalType: 'allocation_rule' | 'settlement_final' | 'order_closure';
  approvedByRole: UserRole;
  approvedByName: string;
  notes: string;
  createdAt: string;
}

export interface AllocationRuleConfig {
  id: string;
  groupId: string;
  ruleName: string;
  method: AllocationMethod;
  description: string;
  isApproved: boolean;
}

export interface MemberSettlementLine {
  id: string;
  orderId: string;
  memberId: string;
  memberName: string;
  allocationMethod: AllocationMethod;
  confirmedQuantity: number;
  directContributionValue: number;
  grossShare: number;
  expenseReimbursement: number;
  netPayable: number;
  alreadyPaid: number;
  outstanding: number;
  roundingAdjustment: number;
  status: 'simulated' | 'approved' | 'partially_paid' | 'paid';
}

export interface SettlementCalculationResult {
  orderId: string;
  orderCode: string;
  allocationMethod: AllocationMethod;
  revenueReceived: number;
  verifiedExpensesTotal: number;
  unverifiedExpensesTotal: number;
  disputedExpensesTotal: number;
  otherApprovedDeductions: number;
  distributableAmount: number;
  isNegativeNet: boolean;
  totalAllocated: number;
  roundingAdjustmentTotal: number;
  unresolvedDiscrepancyCount: number;
  memberLines: MemberSettlementLine[];
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  settlementId: string;
  memberId: string;
  memberName: string;
  amount: number;
  method: 'upi' | 'bank_transfer' | 'cash';
  reference: string;
  paidAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorRole: UserRole;
  actorName: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  memberId?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface VoiceSessionLog {
  id: string;
  userId: string;
  language: VoiceLanguage;
  provider: string;
  transcript: string;
  intent: string;
  confirmed: boolean;
  createdAt: string;
}

export interface HisaabWorkspaceState {
  groups: ProducerGroup[];
  members: GroupMember[];
  orders: CollectiveOrder[];
  orderItems: OrderItemTraceability[];
  contributions: MemberContribution[];
  confirmations: MemberConfirmation[];
  expenses: ExpenseRecord[];
  evidence: EvidenceRecord[];
  matches: TransactionMatch[];
  discrepancies: DiscrepancyRecord[];
  corrections: CorrectionRecord[];
  approvals: ApprovalRecord[];
  allocationRules: AllocationRuleConfig[];
  settlements: MemberSettlementLine[];
  payments: PaymentRecord[];
  orderSummaries?: Record<string, SettlementCalculationResult>;
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  voiceSessions: VoiceSessionLog[];
  settings: {
    defaultLanguage: VoiceLanguage;
    requireReceiptForAboveAmount: number;
    voiceProviderMode: 'bhashini_or_fallback';
    bhashiniConfigured: boolean;
  };
}

export type VoiceIntent =
  | 'record_expense'
  | 'record_contribution'
  | 'record_payment'
  | 'create_order'
  | 'dispute_contribution'
  | 'confirm_contribution'
  | 'explain_settlement'
  | 'ask_payment'
  | 'query_payment_status'
  | 'query_revenue'
  | 'query_expenses'
  | 'query_unverified_expenses'
  | 'query_receipts'
  | 'query_discrepancies'
  | 'query_settlement_pending'
  | 'query_pending_confirmations'
  | 'query_production'
  | 'query_delivery'
  | 'query_orders_ready'
  | 'query_my_contributions'
  | 'query_receipt_upload_help'
  | 'query_order_statement'
  | 'query_groups'
  | 'query_members'
  | 'query_pending_orders'
  | 'query_audit_history'
  | 'query_system_status'
  | 'unclear';

export interface VoiceActionDraft {
  intent:
    | 'record_expense'
    | 'record_contribution'
    | 'record_payment'
    | 'create_order'
    | 'dispute_contribution'
    | 'confirm_contribution';
  orderId?: string;
  orderCode?: string;
  memberId?: string;
  memberName?: string;
  category?: 'raw_materials' | 'packaging' | 'transportation' | 'other_approved';
  contributionType?: 'production' | 'raw_material' | 'cash_advance' | 'packaging_labor';
  amount?: number;
  quantity?: number;
  unit?: string;
  paymentMethod?: 'upi' | 'cash' | 'bank_transfer';
  transactionRef?: string;
  productName?: string;
  agreedOrderValue?: number;
  contributionId?: string;
  proposedCorrection?: string;
  notes?: string;
}

export interface VoiceConversationContext {
  lastOrderId?: string;
  lastOrderCode?: string;
  lastMemberId?: string;
  lastMemberName?: string;
  lastIntent?: VoiceIntent;
  pendingDraft?: VoiceActionDraft | null;
}

export interface VoiceProviderStatus {
  bhashiniConfigured: boolean;
  googleSpeechConfigured: boolean;
  geminiAvailable: boolean;
  serverSttConfigured: boolean;
  activeSttProvider: string;
  activeTtsProvider: string;
  activeParserProvider: string;
  activeProvider: string;
  supportedLanguages: VoiceLanguage[];
}

export interface VoiceConverseResponse {
  intent: VoiceIntent;
  confidence: number;
  needsClarification: boolean;
  clarificationPrompt: string;
  readbackConfirmation: string;
  spokenReply: string;
  requiresConfirmation: boolean;
  authorized: boolean;
  errorCode?: string;
  extracted: {
    orderCode?: string | null;
    memberName?: string | null;
    category?: string | null;
    contributionType?: string | null;
    amount?: number | null;
    quantity?: number | null;
    unit?: string | null;
    paymentMethod?: string | null;
    transactionRef?: string | null;
    productName?: string | null;
    agreedOrderValue?: number | null;
  };
  draft?: VoiceActionDraft | null;
  facts?: Record<string, unknown>;
  context: VoiceConversationContext;
  providerUsed: string;
}

