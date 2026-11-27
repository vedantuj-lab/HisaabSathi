import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  IndianRupee,
  Scale,
  ShieldAlert,
  Volume2,
} from 'lucide-react';
import { APP_PHOTOS, PhotoBanner } from '../PhotoBanner.tsx';
import { calculateDeterministicSettlement } from '../../reconciliation/engine.ts';
import { apiClient } from '../../services/apiClient.ts';
import { generateOrderClosurePassportPdf } from '../../services/pdfPassport.ts';
import {
  AllocationMethod,
  AuthSession,
  HisaabWorkspaceState,
  SettlementCalculationResult,
  VoiceLanguage,
} from '../../types/hisaab.ts';
import { speakText } from '../../voice/voiceService.ts';

interface Props {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  mode: 'simulator' | 'settlements' | 'passport';
  onRefresh: () => Promise<void>;
}

const METHOD_LABELS: Record<AllocationMethod, string> = {
  equal: 'Equal Distribution',
  quantity_based: 'Quantity-Based Share',
  contribution_based: 'Contribution-Value Share',
  custom_weighted: '60% Qty + 40% Equal Base',
};

const METHOD_CARD_STYLES: Record<
  AllocationMethod,
  {
    border: string;
    selectedCls: string;
    iconBg: string;
    badgeCls: string;
    tag: string;
  }
> = {
  equal: {
    border: 'border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-indigo-50/50',
    selectedCls:
      'border-blue-700 bg-gradient-to-br from-blue-50 via-indigo-50 to-white ring-2 ring-blue-500/25 shadow-md',
    iconBg: 'bg-gradient-to-br from-blue-600 to-indigo-600 text-white',
    badgeCls: 'bg-blue-100 text-blue-900',
    tag: 'Even Split',
  },
  quantity_based: {
    border: 'border-emerald-200 bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/50',
    selectedCls:
      'border-emerald-700 bg-gradient-to-br from-emerald-50 via-teal-50 to-white ring-2 ring-emerald-500/25 shadow-md',
    iconBg: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white',
    badgeCls: 'bg-emerald-100 text-emerald-900',
    tag: 'Pro-Rata Output',
  },
  contribution_based: {
    border: 'border-purple-200 bg-gradient-to-br from-white via-purple-50/40 to-fuchsia-50/50',
    selectedCls:
      'border-purple-700 bg-gradient-to-br from-purple-50 via-fuchsia-50 to-white ring-2 ring-purple-500/25 shadow-md',
    iconBg: 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white',
    badgeCls: 'bg-purple-100 text-purple-900',
    tag: 'Value Weighted',
  },
  custom_weighted: {
    border: 'border-amber-200 bg-gradient-to-br from-white via-amber-50/40 to-orange-50/50',
    selectedCls:
      'border-amber-600 bg-gradient-to-br from-amber-50 via-orange-50 to-white ring-2 ring-amber-500/25 shadow-md',
    iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
    badgeCls: 'bg-amber-100 text-amber-900',
    tag: 'Hybrid Floor',
  },
};

export const SettlementPassportModule: React.FC<Props> = ({
  session,
  workspace,
  mode,
  onRefresh,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState(
    workspace.orders[0]?.id || 'ord_hs_024'
  );
  const [selectedMethod, setSelectedMethod] =
    useState<AllocationMethod>('quantity_based');
  const [simulations, setSimulations] = useState<Record<
    AllocationMethod,
    SettlementCalculationResult
  > | null>(null);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [closeOrderOnApprove, setCloseOrderOnApprove] = useState(false);

  // Payment form
  const [payMemberId, setPayMemberId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'upi' | 'bank_transfer' | 'cash'>('upi');
  const [payAdjustmentReason, setPayAdjustmentReason] = useState('');

  // Voice settlement explanation
  const [voiceExplainLang, setVoiceExplainLang] = useState<VoiceLanguage>('hi-IN');
  const [voiceQuestion, setVoiceQuestion] = useState(
    'Why is my settlement this amount and is any expense under review?'
  );
  const [spokenExplanation, setSpokenExplanation] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeOrder =
    workspace.orders.find((o) => o.id === selectedOrderId) || workspace.orders[0];

  const isManager =
    session.role === 'treasurer' ||
    session.role === 'representative' ||
    session.role === 'admin';

  useEffect(() => {
    if (mode === 'simulator' && isManager && activeOrder) {
      apiClient
        .simulateSettlements(activeOrder.id)
        .then((res) => setSimulations(res))
        .catch((err) => setError(err.message));
    }
  }, [mode, isManager, activeOrder?.id, workspace.expenses, workspace.contributions]);

  const currentSummary = useMemo(() => {
    if (!activeOrder) return null;
    if (mode === 'simulator' && simulations && simulations[selectedMethod]) {
      return simulations[selectedMethod];
    }
    if (workspace.orderSummaries && workspace.orderSummaries[activeOrder.id]) {
      return workspace.orderSummaries[activeOrder.id];
    }
    return calculateDeterministicSettlement({
      order: activeOrder,
      members: workspace.members,
      contributions: workspace.contributions,
      expenses: workspace.expenses,
      discrepancies: workspace.discrepancies,
      payments: workspace.payments,
      allocationMethod: activeOrder.approvedAllocationRule || selectedMethod,
      existingStatus:
        activeOrder.reconciliationStatus === 'closed' ||
        activeOrder.reconciliationStatus === 'reconciled'
          ? 'approved'
          : 'simulated',
    });
  }, [activeOrder, mode, simulations, selectedMethod, workspace]);

  const effectivePayMemberId = useMemo(() => {
    if (!currentSummary) return '';
    return currentSummary.memberLines.some((l) => l.memberId === payMemberId)
      ? payMemberId
      : currentSummary.memberLines[0]?.memberId || '';
  }, [currentSummary, payMemberId]);

  const selectedPayLine = useMemo(() => {
    if (!currentSummary) return undefined;
    return currentSummary.memberLines.find((l) => l.memberId === effectivePayMemberId);
  }, [currentSummary, effectivePayMemberId]);

  const exceedsOutstanding =
    selectedPayLine !== undefined &&
    Number(payAmount || 0) > selectedPayLine.outstanding + 0.01;

  const handleApproveSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setError(null);
    setFeedback(null);
    try {
      await apiClient.approveSettlement(activeOrder.id, {
        allocationMethod: selectedMethod,
        notes:
          approvalNotes ||
          `Approved ${METHOD_LABELS[selectedMethod]} for ${activeOrder.orderCode}.`,
        closeOrder: closeOrderOnApprove,
      });
      setApprovalNotes('');
      setFeedback(
        closeOrderOnApprove
          ? `Settlement approved and Order ${activeOrder.orderCode} closed.`
          : `Settlement approved using ${METHOD_LABELS[selectedMethod]}.`
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !currentSummary) return;
    const targetMemberId = effectivePayMemberId;
    if (!targetMemberId) return;
    const settlementRow =
      workspace.settlements.find(
        (s) => s.orderId === activeOrder.id && s.memberId === targetMemberId
      ) || currentSummary.memberLines.find((l) => l.memberId === targetMemberId);

    if (!settlementRow) return;
    setError(null);
    setFeedback(null);
    try {
      await apiClient.recordPayment({
        orderId: activeOrder.id,
        settlementId: settlementRow.id,
        memberId: targetMemberId,
        amount: Number(payAmount),
        method: payMethod,
        authorizedAdjustmentReason: exceedsOutstanding ? payAdjustmentReason : undefined,
      });
      setPayAmount('');
      setPayAdjustmentReason('');
      setFeedback(`Recorded payment of ₹${payAmount} to ${settlementRow.memberName}.`);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVoiceExplain = async () => {
    if (!activeOrder) return;
    setError(null);
    try {
      const res = await apiClient.explainVoiceSettlement(
        voiceQuestion,
        activeOrder.id,
        voiceExplainLang,
        session.memberId
      );
      setSpokenExplanation(res.spokenReply);
      speakText(res.spokenReply, voiceExplainLang);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDownloadPassport = () => {
    if (!activeOrder || !currentSummary) return;
    const ref = generateOrderClosurePassportPdf(
      activeOrder,
      workspace,
      currentSummary
    );
    setFeedback(`Downloaded Digital Order Closure Passport (${ref}).`);
  };

  if (!activeOrder || !currentSummary) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-base text-slate-600">
        No order available for settlement inspection.
      </div>
    );
  }

  const visibleMemberLines =
    session.role === 'member'
      ? currentSummary.memberLines.filter((l) => l.memberId === session.memberId)
      : currentSummary.memberLines;

  const orderGroup =
    workspace.groups.find((g) => g.id === activeOrder.groupId) || workspace.groups[0];
  const orderTraceability = workspace.orderItems.filter(
    (i) => i.orderId === activeOrder.id
  );
  const orderContribs = workspace.contributions.filter(
    (c) => c.orderId === activeOrder.id
  );
  const orderExpenses = workspace.expenses.filter((e) => e.orderId === activeOrder.id);
  const orderDiscs = workspace.discrepancies.filter((d) => d.orderId === activeOrder.id);
  const orderCorrections = workspace.corrections.filter(
    (c) => c.orderId === activeOrder.id
  );
  const orderApprovals = workspace.approvals.filter((a) => a.orderId === activeOrder.id);
  const orderPayments = workspace.payments.filter((p) => p.orderId === activeOrder.id);

  const closureLabel =
    currentSummary.unresolvedDiscrepancyCount > 0
      ? `Open Exceptions Present (${currentSummary.unresolvedDiscrepancyCount} unresolved)`
      : activeOrder.reconciliationStatus === 'closed'
      ? 'Closed & Fully Reconciled'
      : activeOrder.reconciliationStatus === 'reconciled'
      ? 'Reconciled (Ready for Final Closure)'
      : 'In Review';

  return (
    <div className="space-y-6 animate-fade-slide">
      <PhotoBanner
        src={
          mode === 'simulator'
            ? APP_PHOTOS.settlementDiscussion
            : mode === 'settlements'
            ? APP_PHOTOS.payoutsUpi
            : APP_PHOTOS.orderPassport
        }
        alt={
          mode === 'simulator'
            ? 'Producer group reviewing settlement distribution rules'
            : mode === 'settlements'
            ? 'Tracking UPI and bank payouts to members'
            : 'Digital Order Closure Passport summary document'
        }
        gradientOverlayClass={
          mode === 'simulator'
            ? 'bg-gradient-to-r from-[#052E16]/95 via-purple-900/85 via-indigo-900/75 to-amber-700/65'
            : mode === 'passport'
            ? 'bg-gradient-to-r from-[#0F172A]/95 via-indigo-950/85 via-purple-900/75 to-amber-700/60'
            : 'bg-gradient-to-r from-[#064E3B]/95 via-teal-900/85 via-cyan-800/75 to-blue-800/65'
        }
        minHeightClass="min-h-[172px]"
      >
        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 sm:flex-row sm:items-center text-white">
          <div>
            <p className="text-sm font-bold text-amber-200">
              {mode === 'simulator'
                ? 'Deterministic allocation comparison across four fair rules before manual approval'
                : mode === 'passport'
                ? 'Complete audit-grade order closure statement with verified totals and open exception disclosure'
                : 'Transparent member-wise statements, disbursement tracking, and voice explanations'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
              {mode === 'simulator'
                ? 'Settlement What-If Simulator'
                : mode === 'passport'
                ? 'Digital Order Closure Passport'
                : session.role === 'member'
                ? 'My Settlement & Voice Explainer'
                : 'Settlements & Member Payments'}
            </h2>
          </div>

          <select
            aria-label="Order selector for settlement"
            value={activeOrder.id}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="rounded-xl border border-white/30 bg-slate-950/90 px-4 py-2.5 min-h-[44px] text-sm font-bold text-white shadow-sm focus:border-amber-300 focus:outline-none"
          >
            {workspace.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderCode} · {o.productName} ({o.reconciliationStatus})
              </option>
            ))}
          </select>
        </div>
      </PhotoBanner>

      {feedback && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 text-sm font-semibold text-emerald-900 shadow-sm">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-300 bg-gradient-to-r from-rose-50 to-red-50 p-4 text-sm font-semibold text-rose-900 shadow-sm">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-700" />
          <span>{error}</span>
        </div>
      )}

      {/* Deterministic Formula Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {[
          {
            label: 'Revenue Received',
            val: `₹${currentSummary.revenueReceived.toLocaleString('en-IN')}`,
            cls: 'border-cyan-200 bg-gradient-to-br from-cyan-50 via-sky-50 to-white text-cyan-950',
            labelCls: 'text-cyan-900',
          },
          {
            label: 'Verified Expenses',
            val: `₹${currentSummary.verifiedExpensesTotal.toLocaleString('en-IN')}`,
            cls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-green-50 to-white text-emerald-950',
            labelCls: 'text-emerald-900',
          },
          {
            label: 'Unverified (Excluded)',
            val: `₹${currentSummary.unverifiedExpensesTotal.toLocaleString('en-IN')}`,
            cls: 'border-amber-200 bg-gradient-to-br from-amber-50 via-yellow-50 to-white text-amber-950',
            labelCls: 'text-amber-900',
          },
          {
            label: 'Disputed (Excluded)',
            val: `₹${currentSummary.disputedExpensesTotal.toLocaleString('en-IN')}`,
            cls: 'border-rose-200 bg-gradient-to-br from-rose-50 via-pink-50 to-white text-rose-950',
            labelCls: 'text-rose-900',
          },
          {
            label: 'Distributable Surplus',
            val: `₹${currentSummary.distributableAmount.toLocaleString('en-IN')}`,
            cls: currentSummary.isNegativeNet
              ? 'border-red-400 bg-gradient-to-br from-red-100 to-rose-50 text-red-950'
              : 'border-teal-300 bg-gradient-to-br from-teal-50 via-emerald-50 to-cyan-50 text-teal-950',
            labelCls: currentSummary.isNegativeNet ? 'text-red-900' : 'text-teal-900',
          },
          {
            label: 'Open Discrepancies',
            val: String(currentSummary.unresolvedDiscrepancyCount),
            cls:
              currentSummary.unresolvedDiscrepancyCount > 0
                ? 'border-rose-300 bg-gradient-to-br from-rose-50 via-orange-50 to-white text-rose-950'
                : 'border-green-300 bg-gradient-to-br from-green-50 via-emerald-50 to-white text-green-950',
            labelCls:
              currentSummary.unresolvedDiscrepancyCount > 0 ? 'text-rose-900' : 'text-green-900',
          },
        ].map((box) => (
          <div
            key={box.label}
            className={`rounded-2xl border p-4 sm:p-5 shadow-sm transition-transform hover:-translate-y-0.5 ${box.cls}`}
          >
            <div className={`text-sm font-bold ${box.labelCls}`}>{box.label}</div>
            <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold">
              {box.val}
            </div>
          </div>
        ))}
      </div>

      {/* What-If Simulator Comparison Cards */}
      {mode === 'simulator' && simulations && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {(Object.keys(METHOD_LABELS) as AllocationMethod[]).map((method) => {
              const sim = simulations[method];
              const isSelected = selectedMethod === method;
              const style = METHOD_CARD_STYLES[method];
              return (
                <div
                  key={method}
                  onClick={() => setSelectedMethod(method)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelectedMethod(method);
                  }}
                  className={`cursor-pointer rounded-2xl border p-5 transition-all ${
                    isSelected ? style.selectedCls : `${style.border} hover:shadow-md`
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${style.badgeCls}`}
                      >
                        {style.tag}
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-900 mt-1.5">
                        {METHOD_LABELS[method]}
                      </h3>
                    </div>
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-sm shrink-0 ${style.iconBg}`}
                    >
                      <Scale className="h-4.5 w-4.5" />
                    </div>
                  </div>
                  <div className="space-y-2 text-sm">
                    {sim.memberLines.map((line) => (
                      <div key={line.memberId} className="flex justify-between">
                        <span className="text-slate-700 font-medium">{line.memberName}</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          ₹{line.netPayable.toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200/80 flex justify-between text-sm text-slate-700 font-medium">
                    <span>Total Reconciled</span>
                    <span className="font-mono font-bold text-emerald-900">
                      ₹{sim.totalAllocated.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {isManager && (
            <form
              onSubmit={handleApproveSettlement}
              className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-white via-emerald-50/40 to-purple-50/40 p-6 flex flex-col gap-4 lg:flex-row lg:items-end shadow-sm"
            >
              <div className="flex-1 space-y-2.5">
                <label className="block text-sm font-bold text-slate-900">
                  Selected Rule for Approval: {METHOD_LABELS[selectedMethod]} (Manual Approval Required)
                </label>
                <input
                  type="text"
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  placeholder="Approval note (e.g. Agreed in Sakhi Udyog meeting)"
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                />
                <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={closeOrderOnApprove}
                    onChange={(e) => setCloseOrderOnApprove(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Mark Order {activeOrder.orderCode} as Closed after approval
                </label>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-purple-700 px-6 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 shrink-0 transition-opacity"
              >
                Approve Allocation &amp; Lock Settlement
              </button>
            </form>
          )}
        </div>
      )}

      {/* Member-Wise Settlement Table + Payment Recording + Voice Explanation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-emerald-200 bg-white overflow-hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-gradient-to-r from-white via-emerald-50/45 to-teal-50/45 px-6 py-5">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Member-Wise Settlement Breakdown ({METHOD_LABELS[currentSummary.allocationMethod]})
              </h3>
              <p className="text-sm text-slate-600 mt-0.5">
                Rounding adjustment reconciled: ₹{currentSummary.roundingAdjustmentTotal}
              </p>
            </div>
            {mode === 'passport' && (
              <button
                type="button"
                onClick={handleDownloadPassport}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-slate-900 via-indigo-900 to-purple-900 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 whitespace-nowrap transition-opacity"
              >
                <Download className="h-4 w-4 text-amber-300" />
                Download Order Passport PDF
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px]">
              <thead className="bg-gradient-to-r from-emerald-950 via-teal-900 to-cyan-900 text-white text-sm">
                <tr>
                  <th className="px-4 py-3.5 font-bold">Member</th>
                  <th className="px-4 py-3.5 font-bold text-right">Confirmed Qty</th>
                  <th className="px-4 py-3.5 font-bold text-right">Approved Amount</th>
                  <th className="px-4 py-3.5 font-bold text-right">Amount Paid</th>
                  <th className="px-4 py-3.5 font-bold text-right">Outstanding</th>
                  <th className="px-4 py-3.5 font-bold">Payment Method</th>
                  <th className="px-4 py-3.5 font-bold">Payment Reference</th>
                  <th className="px-4 py-3.5 font-bold">Payment Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-100/70">
                {visibleMemberLines.map((line, idx) => {
                  const memberPayments = workspace.payments.filter(
                    (p) => p.orderId === activeOrder.id && p.memberId === line.memberId
                  );
                  const latestPayment = memberPayments[0];
                  const displayStatus =
                    line.status === 'paid'
                      ? 'Paid'
                      : line.status === 'partially_paid'
                      ? 'Partially Paid'
                      : line.status === 'approved'
                      ? 'Approved'
                      : 'Pending';
                  return (
                    <tr
                      key={line.memberId}
                      className={
                        idx % 2 === 1
                          ? 'bg-emerald-50/25 hover:bg-emerald-50/60'
                          : 'bg-white hover:bg-emerald-50/40'
                      }
                    >
                      <td className="px-4 py-4 font-bold text-slate-900">
                        {line.memberName}
                      </td>
                      <td className="px-4 py-4 text-right font-mono tabular-nums font-medium text-slate-800">
                        {line.confirmedQuantity}
                      </td>
                      <td className="px-4 py-4 text-right font-mono tabular-nums font-bold text-slate-950">
                        ₹{line.netPayable.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-4 text-right font-mono tabular-nums text-emerald-800 font-bold">
                        ₹{line.alreadyPaid.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-4 text-right font-mono tabular-nums font-bold text-amber-900">
                        ₹{line.outstanding.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-4 uppercase font-mono text-sm text-slate-700">
                        {latestPayment ? latestPayment.method.replace('_', ' ') : '—'}
                      </td>
                      <td className="px-4 py-4 font-mono text-sm text-slate-700">
                        {latestPayment ? latestPayment.reference : '—'}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                            line.status === 'paid'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : line.status === 'partially_paid'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : line.status === 'approved'
                              ? 'border-blue-200 bg-blue-50 text-blue-800'
                              : 'border-purple-200 bg-purple-50 text-purple-900'
                          }`}
                        >
                          {line.status === 'paid' || line.status === 'approved' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          {displayStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          {/* Voice-Based Settlement Explanation */}
          <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-white via-purple-50/50 to-fuchsia-50/40 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-sm">
                  <Volume2 className="h-4 w-4" />
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Voice Settlement Explainer
                </h3>
              </div>
              <select
                value={voiceExplainLang}
                onChange={(e) => setVoiceExplainLang(e.target.value as VoiceLanguage)}
                className="rounded-xl border border-purple-200 bg-white px-3 py-2 min-h-[40px] text-sm font-semibold text-purple-950"
              >
                <option value="hi-IN">Hindi</option>
                <option value="mr-IN">Marathi</option>
                <option value="hinglish">Hinglish</option>
                <option value="en-IN">English</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={voiceQuestion}
              onChange={(e) => setVoiceQuestion(e.target.value)}
              className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-[15px] focus:border-purple-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleVoiceExplain}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 via-fuchsia-600 to-blue-700 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
            >
              <Volume2 className="h-4 w-4" />
              Explain Settlement by Voice
            </button>
            {spokenExplanation && (
              <p className="rounded-xl border border-purple-200 bg-white/90 p-4 text-[15px] leading-relaxed text-purple-950 shadow-sm">
                {spokenExplanation}
              </p>
            )}
          </div>

          {/* Record Payment (Treasurer / Admin) */}
          {(session.role === 'treasurer' || session.role === 'admin') &&
            mode !== 'passport' && (
              <form
                onSubmit={handleRecordPayment}
                className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/45 to-amber-50/35 p-6 space-y-4 shadow-sm"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
                    <IndianRupee className="h-4 w-4" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Record Member Disbursement
                  </h3>
                </div>
                <select
                  value={effectivePayMemberId}
                  onChange={(e) => setPayMemberId(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                >
                  {currentSummary.memberLines.map((l) => (
                    <option key={l.memberId} value={l.memberId}>
                      {l.memberName} (Outstanding ₹{l.outstanding})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min="1"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount ₹"
                    className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                  />
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as any)}
                    className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                  >
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                {exceedsOutstanding && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5">
                    <p className="text-sm font-semibold text-amber-950">
                      Amount exceeds remaining approved payable (₹
                      {selectedPayLine?.outstanding.toLocaleString('en-IN')}). Enter an
                      authorised adjustment reason to record this disbursement:
                    </p>
                    <input
                      type="text"
                      required
                      value={payAdjustmentReason}
                      onChange={(e) => setPayAdjustmentReason(e.target.value)}
                      placeholder="Authorised adjustment reason..."
                      className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 min-h-[42px] text-[15px]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-green-700 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
                >
                  Record Payment
                </button>
              </form>
            )}

          {mode === 'passport' && (
            <div className="rounded-2xl border border-amber-300 bg-gradient-to-br from-[#0F172A] via-indigo-950 to-purple-950 p-6 text-white space-y-4 shadow-lg">
              <div className="flex items-center gap-2.5 text-amber-300">
                <Award className="h-5 w-5" />
                <h3 className="font-display text-lg font-bold">
                  Digital Passport Ready
                </h3>
              </div>
              <p className="text-[15px] text-slate-200 leading-relaxed">
                Contains all 17 reconciliation sections for Order {activeOrder.orderCode},
                including open exception disclosures if any discrepancies remain.
              </p>
              <button
                type="button"
                onClick={handleDownloadPassport}
                className="w-full rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 py-3 min-h-[44px] text-sm font-bold text-slate-950 shadow-md hover:opacity-95 transition-opacity"
              >
                Export PDF Passport
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Full 17-Section On-Screen Digital Order Closure Passport */}
      {mode === 'passport' && (
        <div className="rounded-2xl border border-indigo-200 bg-white p-6 sm:p-7 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-100 pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-sm">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Order Closure Statement Preview · {activeOrder.orderCode}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  All 17 audit sections included in the exported PDF
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold ${
                currentSummary.unresolvedDiscrepancyCount > 0
                  ? 'border-red-300 bg-gradient-to-r from-red-50 to-rose-50 text-red-900'
                  : 'border-emerald-300 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-900'
              }`}
            >
              {currentSummary.unresolvedDiscrepancyCount > 0 ? (
                <ShieldAlert className="h-4 w-4 text-red-700" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              )}
              17. Closure Status: {closureLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3 text-[15px]">
            <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/40 to-white p-5 space-y-1.5">
              <p className="font-bold text-indigo-950">1. Group Information</p>
              <p className="text-slate-800 font-medium">{orderGroup?.name}</p>
              <p className="text-sm text-slate-600">
                {orderGroup?.location} · Reg: {orderGroup?.registrationCode}
              </p>
            </div>

            <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50/40 to-white p-5 space-y-1.5">
              <p className="font-bold text-purple-950">2. Order Information</p>
              <p className="text-slate-800 font-medium">
                {activeOrder.orderCode} · {activeOrder.productName}
              </p>
              <p className="text-sm text-slate-600">
                Buyer: {activeOrder.customerRef} · {activeOrder.orderDate} →{' '}
                {activeOrder.deliveryDate}
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/60 to-cyan-50/40 p-5 space-y-1.5">
              <p className="font-bold text-blue-950">3 &amp; 4. Agreed Value vs Received</p>
              <p className="font-mono tabular-nums text-blue-900">
                Agreed Order Value: ₹{activeOrder.agreedOrderValue.toLocaleString('en-IN')}
              </p>
              <p className="font-mono tabular-nums text-cyan-900 font-bold">
                Revenue Actually Received: ₹
                {activeOrder.revenueReceived.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white p-5 space-y-1.5">
              <p className="font-bold text-emerald-950">
                5, 6 &amp; 7. Expense Classification
              </p>
              <p className="font-mono tabular-nums text-emerald-900">
                Verified: ₹{currentSummary.verifiedExpensesTotal.toLocaleString('en-IN')}
              </p>
              <p className="font-mono tabular-nums text-amber-900">
                Unverified (Excluded): ₹
                {currentSummary.unverifiedExpensesTotal.toLocaleString('en-IN')}
              </p>
              <p className="font-mono tabular-nums text-rose-900">
                Disputed (Excluded): ₹
                {currentSummary.disputedExpensesTotal.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50/60 to-cyan-50/40 p-5 space-y-1.5">
              <p className="font-bold text-teal-950">8 &amp; 13. Surplus &amp; Rule</p>
              <p className="font-mono tabular-nums font-bold text-teal-900">
                Distributable Surplus: ₹
                {currentSummary.distributableAmount.toLocaleString('en-IN')}
              </p>
              <p className="text-sm text-slate-700 font-medium">
                Rule: {METHOD_LABELS[currentSummary.allocationMethod]}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/50 to-orange-50/30 p-5 space-y-1.5">
              <p className="font-bold text-amber-950">10. Production &amp; Delivery</p>
              {orderTraceability.map((t) => (
                <p key={t.id} className="text-sm text-slate-800 font-medium">
                  Req {t.requiredQty} · Prod {t.producedQty} · Acc {t.acceptedQty} · Rej{' '}
                  {t.rejectedQty} · Del {t.deliveredQty} {t.unit}
                </p>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 text-[15px]">
            <div className="rounded-xl border border-rose-200 bg-gradient-to-br from-rose-50/40 to-white p-5 space-y-2">
              <p className="font-bold text-rose-950">
                9, 11 &amp; 12. Contributions, Discrepancies &amp; Corrections
              </p>
              <p className="text-slate-700">
                • Contributions logged: {orderContribs.length} (
                {orderContribs.filter((c) => c.confirmationStatus === 'confirmed').length}{' '}
                confirmed)
              </p>
              <p className="text-slate-700">
                • Expense items: {orderExpenses.length} | Discrepancies: {orderDiscs.length} (
                {currentSummary.unresolvedDiscrepancyCount} open)
              </p>
              <p className="text-slate-700">
                • Corrections logged in audit history: {orderCorrections.length}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/40 to-white p-5 space-y-2">
              <p className="font-bold text-emerald-950">
                14, 15 &amp; 16. Approvals &amp; Disbursements
              </p>
              <p className="text-slate-700">
                • Approval entries: {orderApprovals.length} (
                {orderApprovals[0]?.approvedByName || 'Pending final sign-off'})
              </p>
              <p className="text-slate-700">
                • Recorded member payments: {orderPayments.length} totalling ₹
                {orderPayments.reduce((s, p) => s + p.amount, 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
