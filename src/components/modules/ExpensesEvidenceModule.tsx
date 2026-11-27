import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  MessageSquarePlus,
  Receipt,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { APP_PHOTOS, PhotoBanner } from '../PhotoBanner.tsx';
import { apiClient } from '../../services/apiClient.ts';
import { AuthSession, ExpenseRecord, HisaabWorkspaceState } from '../../types/hisaab.ts';

interface Props {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  mode: 'expenses' | 'evidence';
  onRefresh: () => Promise<void>;
}

type ExpenseFilterTab =
  | 'all'
  | 'verified'
  | 'unverified'
  | 'disputed'
  | 'missing_evidence';

export const ExpensesEvidenceModule: React.FC<Props> = ({
  session,
  workspace,
  mode,
  onRefresh,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState(
    workspace.orders[0]?.id || 'ord_hs_024'
  );
  const [filterTab, setFilterTab] = useState<ExpenseFilterTab>(
    mode === 'evidence' ? 'unverified' : 'all'
  );
  const [category, setCategory] = useState<
    'raw_materials' | 'packaging' | 'transportation' | 'other_approved'
  >('raw_materials');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'bank_transfer'>('upi');
  const [memberId, setMemberId] = useState(
    session.memberId || workspace.members[0]?.id || 'mem_priya'
  );
  const [txRef, setTxRef] = useState('');
  const [explanation, setExplanation] = useState('');

  // Receipt upload & OCR
  const [targetExpenseId, setTargetExpenseId] = useState('');
  const [ocrOverrideAmount, setOcrOverrideAmount] = useState('');
  const [vendorName, setVendorName] = useState('Local Market Supplier');
  const [uploading, setUploading] = useState(false);

  // Interactive Receipt & OCR Inspection Modal
  const [inspectingExpense, setInspectingExpense] = useState<ExpenseRecord | null>(null);
  const [clarifyingExpId, setClarifyingExpId] = useState<string | null>(null);
  const [clarifyNote, setClarifyNote] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedOrder = workspace.orders.find((o) => o.id === selectedOrderId);
  const orderExpenses = workspace.expenses.filter((e) => e.orderId === selectedOrderId);
  const effectiveTargetExpenseId = orderExpenses.some((e) => e.id === targetExpenseId)
    ? targetExpenseId
    : orderExpenses[0]?.id || '';

  const filteredExpenses = useMemo(() => {
    return orderExpenses.filter((exp) => {
      const hasEv = workspace.evidence.some((v) => v.expenseId === exp.id);
      if (filterTab === 'all') return true;
      if (filterTab === 'verified') return exp.verificationStatus === 'verified';
      if (filterTab === 'unverified') return exp.verificationStatus === 'unverified';
      if (filterTab === 'disputed') {
        return (
          exp.verificationStatus === 'disputed' ||
          exp.verificationStatus === 'duplicate_flagged'
        );
      }
      if (filterTab === 'missing_evidence') return !hasEv;
      return true;
    });
  }, [orderExpenses, workspace.evidence, filterTab]);

  const canVerifyOrDispute =
    session.role === 'treasurer' || session.role === 'admin';

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiClient.recordExpense({
        orderId: selectedOrderId,
        memberId: session.role === 'member' ? session.memberId : memberId,
        category,
        amount: Number(amount),
        paymentMethod,
        transactionRef: txRef,
        explanation,
        idempotencyKey: `ui_exp_${Date.now()}`,
      });
      setAmount('');
      setTxRef('');
      setExplanation('');
      setFeedback('Expense recorded as awaiting review until supporting receipt is verified.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const expId = effectiveTargetExpenseId;
    if (!expId) {
      setError('Select an expense record before uploading a receipt.');
      return;
    }

    setUploading(true);
    setError(null);
    setFeedback(null);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64Data = String(reader.result || '');
          const res: any = await apiClient.uploadEvidenceOcr({
            orderId: selectedOrderId,
            expenseId: expId,
            fileName: file.name,
            mimeType: file.type || 'image/jpeg',
            base64Data,
            manualTestAmount: ocrOverrideAmount ? Number(ocrOverrideAmount) : undefined,
            manualVendor: vendorName,
          });
          setFeedback(
            `Receipt ${res.evidence.fileName} processed (OCR ₹${res.evidence.ocrExtractedAmount}) · Match status: ${res.match.matchStatus.toUpperCase()}. Manual Treasurer verification still required.${res.ocrNotice ? ` (${res.ocrNotice})` : ''}`
          );
          setOcrOverrideAmount('');
          await onRefresh();
        } catch (err: any) {
          setError(err.message);
        } finally {
          setUploading(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setError(err.message);
      setUploading(false);
    }
  };

  const handleSimulatedReceiptTest = async (expId: string, testAmt: number) => {
    setError(null);
    setFeedback(null);
    try {
      const res: any = await apiClient.uploadEvidenceOcr({
        orderId: selectedOrderId,
        expenseId: expId,
        fileName: `receipt_${testAmt}.jpg`,
        mimeType: 'image/jpeg',
        manualTestAmount: testAmt,
        manualVendor: vendorName,
      });
      setFeedback(
        `Sample receipt attached (OCR ₹${testAmt}) · Match: ${res.match.matchStatus.toUpperCase()}.`
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVerifyDecision = async (
    exp: ExpenseRecord,
    nextStatus: 'verified' | 'disputed'
  ) => {
    setError(null);
    setFeedback(null);
    try {
      await apiClient.correctExpense(exp.id, {
        newVerificationStatus: nextStatus,
        reason:
          nextStatus === 'verified'
            ? `Receipt reviewed and verified by ${session.displayName}.`
            : `Marked disputed after receipt inspection by ${session.displayName}.`,
      });
      setFeedback(
        nextStatus === 'verified'
          ? `Expense ₹${exp.amount} verified and logged in audit trail.`
          : `Expense ₹${exp.amount} marked disputed.`
      );
      setInspectingExpense(null);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitClarification = async (expId: string) => {
    const linkedDisc = workspace.discrepancies.find(
      (d) =>
        d.expenseId === expId &&
        d.status !== 'resolved' &&
        d.status !== 'dismissed'
    );
    if (!linkedDisc) {
      setError('No open discrepancy is currently linked to this expense.');
      return;
    }
    setError(null);
    try {
      await apiClient.clarifyDiscrepancy(linkedDisc.id, clarifyNote);
      setClarifyingExpId(null);
      setClarifyNote('');
      setFeedback('Clarification submitted for Treasurer review.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 animate-fade-slide">
      <PhotoBanner
        src={APP_PHOTOS.evidenceReceipts}
        alt="Supplier receipts, ledger notes, and financial verification desk"
        gradientOverlayClass={
          session.role === 'member'
            ? 'bg-gradient-to-r from-teal-950/95 via-sky-900/80 to-rose-900/65'
            : 'bg-gradient-to-r from-[#0F172A]/95 via-amber-950/80 via-emerald-900/75 to-teal-900/65'
        }
        minHeightClass="min-h-[172px]"
      >
        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 sm:flex-row sm:items-center text-white">
          <div>
            <p className="text-sm font-bold text-amber-200">
              Unverified expenses never count toward settlement · OCR assists comparison only and never auto-approves
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
              {session.role === 'member'
                ? 'My Receipts & Submitted Expenses'
                : 'Expenses & Evidence Verification'}
            </h2>
          </div>
          <select
            aria-label="Select order for expenses"
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="rounded-xl border border-amber-300/40 bg-slate-950/85 px-4 py-2.5 min-h-[44px] text-sm font-bold text-white"
          >
            {workspace.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderCode} · {o.productName}
              </option>
            ))}
          </select>
        </div>
      </PhotoBanner>

      {feedback && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Expense & Evidence Checklist */}
        <div className="lg:col-span-8 rounded-2xl border border-emerald-200 bg-white overflow-hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 px-6 py-5">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {selectedOrder?.orderCode} Expenses &amp; Receipts ({filteredExpenses.length})
            </h3>
            <div className="flex flex-wrap gap-1.5 rounded-xl bg-white/80 border border-emerald-200/70 p-1 text-sm">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'verified', label: 'Verified' },
                  { id: 'unverified', label: 'Awaiting Review' },
                  { id: 'disputed', label: 'Disputed' },
                  { id: 'missing_evidence', label: 'Missing Evidence' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`rounded-lg px-3.5 py-2 min-h-[38px] font-bold whitespace-nowrap transition-all ${
                    filterTab === tab.id
                      ? 'bg-gradient-to-r from-emerald-700 to-teal-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-emerald-50">
            {filteredExpenses.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No expenses match this filter for Order {selectedOrder?.orderCode}.
              </p>
            ) : (
              filteredExpenses.map((exp, idx) => {
                const ev = workspace.evidence.find((v) => v.expenseId === exp.id);
                const match = workspace.matches.find((m) => m.expenseId === exp.id);
                const linkedDisc = workspace.discrepancies.find(
                  (d) =>
                    d.expenseId === exp.id &&
                    d.status !== 'resolved' &&
                    d.status !== 'dismissed'
                );

                return (
                  <div
                    key={exp.id}
                    className={`p-5 space-y-3 transition-colors hover:bg-emerald-50/35 ${
                      idx % 2 === 1 ? 'bg-slate-50/45' : 'bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono tabular-nums text-xl font-bold text-slate-900">
                          ₹{exp.amount.toLocaleString('en-IN')}
                        </span>
                        <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-bold capitalize text-indigo-900">
                          {exp.category.replace('_', ' ')}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-sm font-medium text-slate-700">Paid by {exp.memberName}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-sm uppercase font-mono text-slate-600">
                          {exp.paymentMethod.replace('_', ' ')}
                          {exp.transactionRef ? ` (${exp.transactionRef})` : ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-sm">
                        {exp.verificationStatus === 'verified' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-green-200 bg-green-100 px-3 py-1 font-bold text-green-900">
                            <CheckCircle2 className="h-4 w-4" />
                            Verified
                          </span>
                        ) : exp.verificationStatus === 'unverified' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-100 px-3 py-1 font-bold text-amber-900">
                            <Clock className="h-4 w-4" />
                            Awaiting Review
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-100 px-3 py-1 font-bold text-red-900">
                            <XCircle className="h-4 w-4" />
                            {exp.verificationStatus === 'duplicate_flagged'
                              ? 'Duplicate Flagged'
                              : 'Disputed'}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-[15px] text-slate-700">{exp.explanation}</p>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
                      <div className="text-slate-600">
                        Receipt:{' '}
                        {ev ? (
                          <span className="font-bold text-indigo-800">
                            {ev.fileName} (OCR ₹{ev.ocrExtractedAmount ?? 'N/A'} ·{' '}
                            {ev.ocrVendor || 'Vendor N/A'})
                          </span>
                        ) : (
                          <span className="font-bold text-red-700">Missing Evidence</span>
                        )}
                        {match && (
                          <span className="ml-2 font-mono text-slate-600">
                            · Match: {match.matchStatus.replace('_', ' ')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setInspectingExpense(exp)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 min-h-[40px] text-sm font-bold text-indigo-900 hover:bg-indigo-100"
                        >
                          <Eye className="h-4 w-4" />
                          View Receipt &amp; OCR
                        </button>

                        {linkedDisc && (
                          <button
                            type="button"
                            onClick={() => {
                              setClarifyingExpId(
                                clarifyingExpId === exp.id ? null : exp.id
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 min-h-[40px] text-sm font-bold text-amber-900 hover:bg-amber-100"
                          >
                            <MessageSquarePlus className="h-4 w-4" />
                            Submit Clarification
                          </button>
                        )}

                        {!ev && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSimulatedReceiptTest(exp.id, exp.amount)}
                              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 min-h-[40px] text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              Attach Matching Receipt (₹{exp.amount})
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSimulatedReceiptTest(exp.id, exp.amount + 150)}
                              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 min-h-[40px] text-sm font-semibold text-rose-900 hover:bg-rose-100"
                            >
                              Test Mismatch (+₹150)
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {clarifyingExpId === exp.id && (
                      <div className="flex flex-wrap gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4">
                        <input
                          type="text"
                          value={clarifyNote}
                          onChange={(e) => setClarifyNote(e.target.value)}
                          placeholder="Explain receipt difference or supplier note..."
                          className="flex-1 min-w-[220px] rounded-xl border border-amber-300 bg-white px-3.5 py-2 min-h-[42px] text-[15px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitClarification(exp.id)}
                          className="rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-4 py-2 min-h-[42px] text-sm font-bold text-white"
                        >
                          Send
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: Record Expense & Upload Receipt OCR */}
        <div className="lg:col-span-4 space-y-6">
          <form
            onSubmit={handleRecordExpense}
            className="rounded-2xl border border-amber-200 bg-gradient-to-br from-white via-amber-50/45 to-orange-50/45 p-6 space-y-4 shadow-sm"
          >
            <div className="flex items-center gap-2.5 text-amber-950">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white">
                <Receipt className="h-5 w-5" />
              </span>
              <h3 className="font-display text-lg font-bold">
                Record Order Expense
              </h3>
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
            >
              <option value="raw_materials">Raw Materials</option>
              <option value="packaging">Packaging</option>
              <option value="transportation">Transportation</option>
              <option value="other_approved">Other Approved Expense</option>
            </select>
            {session.role !== 'member' && (
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                {workspace.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    Paid by: {m.name}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount ₹"
                className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
              />
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <input
              type="text"
              value={txRef}
              onChange={(e) => setTxRef(e.target.value)}
              placeholder="Transaction Ref / Bill No."
              className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
            />
            <textarea
              rows={3}
              required
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Explanation of purchase..."
              className="w-full rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-[15px]"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105 shadow-sm"
            >
              Save Expense (Awaiting Review)
            </button>
          </form>

          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-white via-indigo-50/45 to-cyan-50/45 p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-2.5 text-indigo-950">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 to-cyan-600 text-white">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <h3 className="font-display text-lg font-bold">
                Upload Receipt &amp; Run OCR
              </h3>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Extracts vendor, date, and receipt amount for Treasurer comparison. Does not auto-approve.
            </p>
            <select
              value={effectiveTargetExpenseId}
              onChange={(e) => setTargetExpenseId(e.target.value)}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
            >
              {orderExpenses.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  ₹{exp.amount} · {exp.category.replace('_', ' ')} ({exp.memberName})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Vendor Name"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
            />
            <input
              type="number"
              min="1"
              value={ocrOverrideAmount}
              onChange={(e) => setOcrOverrideAmount(e.target.value)}
              placeholder="Optional OCR Amount Override ₹"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
            />
            <label className="cursor-pointer flex items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/80 py-3.5 min-h-[48px] text-sm font-bold text-indigo-900 hover:bg-indigo-100 transition-colors">
              <Upload className="h-4 w-4" />
              {uploading ? 'Extracting & Matching...' : 'Upload Receipt (JPG / PNG / PDF)'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleUploadReceipt}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Receipt & OCR Side-by-Side Comparison Modal */}
      {inspectingExpense && (() => {
        const ev = workspace.evidence.find((v) => v.expenseId === inspectingExpense.id);
        const match = workspace.matches.find((m) => m.expenseId === inspectingExpense.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-indigo-200">
              <div className="flex items-center justify-between border-b border-indigo-100 bg-gradient-to-r from-[#0F172A] via-emerald-900 to-teal-800 px-6 py-5 text-white">
                <div>
                  <h4 className="font-display text-lg font-bold">
                    Receipt &amp; OCR Comparison
                  </h4>
                  <p className="text-sm text-emerald-200 mt-0.5 capitalize">
                    {inspectingExpense.category.replace('_', ' ')} · Paid by{' '}
                    {inspectingExpense.memberName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingExpense(null)}
                  aria-label="Close receipt comparison"
                  className="rounded-lg p-2 text-white/80 hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-6 space-y-5 text-[15px]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                    <p className="text-sm text-amber-900 font-bold">Entered Ledger Claim</p>
                    <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-slate-900">
                      ₹{inspectingExpense.amount.toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-700">
                      Method: {inspectingExpense.paymentMethod.toUpperCase()} · Ref:{' '}
                      {inspectingExpense.transactionRef || 'None'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                    <p className="text-sm text-indigo-800 font-bold">OCR Extracted Receipt</p>
                    <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-indigo-950">
                      {ev?.ocrExtractedAmount !== undefined
                        ? `₹${ev.ocrExtractedAmount.toLocaleString('en-IN')}`
                        : 'Missing'}
                    </p>
                    <p className="mt-1.5 text-sm text-indigo-900">
                      {ev ? `${ev.ocrVendor || 'Vendor'} · ${ev.fileName}` : 'No receipt file attached'}
                    </p>
                  </div>
                </div>

                {ev?.previewDataUrl && ev.mimeType.startsWith('image/') && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100 max-h-72 flex items-center justify-center">
                    <img
                      src={ev.previewDataUrl}
                      alt={ev.fileName}
                      className="max-h-72 object-contain"
                    />
                  </div>
                )}

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="font-bold text-slate-800">Match Engine Result:</span>
                    <span className="font-mono font-bold uppercase text-indigo-900">
                      {match ? match.matchStatus.replace('_', ' ') : 'Pending'}
                    </span>
                  </div>
                  {match && (
                    <p className="text-slate-700">
                      {match.notes} (Variance: ₹{match.varianceAmount})
                    </p>
                  )}
                  <p className="text-slate-600 pt-1">
                    Note: OCR provides supporting comparison data only; Treasurer review confirms final verification.
                  </p>
                </div>

                {canVerifyOrDispute && inspectingExpense.verificationStatus !== 'verified' && (
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleVerifyDecision(inspectingExpense, 'verified')}
                      className="flex-1 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105"
                    >
                      Approve &amp; Mark Verified
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyDecision(inspectingExpense, 'disputed')}
                      className="flex-1 rounded-xl border border-rose-300 bg-rose-50 py-3 min-h-[44px] text-sm font-bold text-rose-800 hover:bg-rose-100"
                    >
                      Mark Disputed
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
