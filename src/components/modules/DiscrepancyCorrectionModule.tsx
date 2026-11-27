import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  History,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { APP_PHOTOS, PhotoBanner } from '../PhotoBanner.tsx';
import { apiClient } from '../../services/apiClient.ts';
import {
  AuthSession,
  DiscrepancyRecord,
  HisaabWorkspaceState,
} from '../../types/hisaab.ts';

interface Props {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  mode: 'discrepancies' | 'corrections';
  onRefresh: () => Promise<void>;
}

const TYPE_LABELS: Record<DiscrepancyRecord['type'], string> = {
  amount_mismatch: 'Amount Mismatch',
  missing_receipt: 'Missing Receipt',
  duplicate_candidate: 'Duplicate Candidate',
  member_dispute: 'Member Dispute',
  quantity_difference: 'Quantity Difference',
  incomplete_payment: 'Incomplete Payment',
};

export const DiscrepancyCorrectionModule: React.FC<Props> = ({
  session,
  workspace,
  mode,
  onRefresh,
}) => {
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'open' | 'clarification_submitted' | 'resolved' | 'dismissed'
  >('all');
  const [typeFilter, setTypeFilter] = useState<'all' | DiscrepancyRecord['type']>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reviewingDisc, setReviewingDisc] = useState<DiscrepancyRecord | null>(null);
  const [clarifyId, setClarifyId] = useState<string | null>(null);
  const [clarifyText, setClarifyText] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Immutable Expense Correction form (Treasurer / Admin)
  const [expenseId, setExpenseId] = useState(
    workspace.expenses.find((e) => e.verificationStatus !== 'verified')?.id ||
      workspace.expenses[0]?.id ||
      ''
  );
  const effectiveExpenseId = workspace.expenses.some((e) => e.id === expenseId)
    ? expenseId
    : workspace.expenses.find((e) => e.verificationStatus !== 'verified')?.id ||
      workspace.expenses[0]?.id ||
      '';
  const [newAmount, setNewAmount] = useState('');
  const [newStatus, setNewStatus] = useState('verified');
  const [reason, setReason] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canResolve =
    session.role === 'treasurer' ||
    session.role === 'representative' ||
    session.role === 'admin';

  const canCorrectExpense =
    session.role === 'treasurer' || session.role === 'admin';

  const filteredDiscrepancies = workspace.discrepancies.filter((d) => {
    const matchStatus = statusFilter === 'all' || d.status === statusFilter;
    const matchType = typeFilter === 'all' || d.type === typeFilter;
    return matchStatus && matchType;
  });

  const handleSubmitClarification = async (id: string) => {
    setError(null);
    setFeedback(null);
    try {
      await apiClient.clarifyDiscrepancy(id, clarifyText);
      setClarifyId(null);
      setClarifyText('');
      setFeedback('Clarification submitted for Treasurer & Representative review.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleResolve = async (
    id: string,
    status: 'resolved' | 'dismissed' | 'open',
    customNote?: string
  ) => {
    setError(null);
    setFeedback(null);
    try {
      const note =
        customNote ||
        (status === 'open'
          ? `Resolution rejected and reopened by ${session.displayName}.`
          : `${status === 'resolved' ? 'Resolved' : 'Dismissed'} after verification by ${session.displayName}.`);
      await apiClient.resolveDiscrepancy(id, status, note);
      setRejectId(null);
      setRejectReason('');
      setFeedback(
        status === 'open'
          ? 'Resolution rejected and discrepancy reopened for follow-up.'
          : `Discrepancy marked ${status}.`
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCorrectExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!effectiveExpenseId) {
      setError('Select an expense record first.');
      return;
    }
    try {
      await apiClient.correctExpense(effectiveExpenseId, {
        newAmount: newAmount ? Number(newAmount) : undefined,
        newVerificationStatus: newStatus,
        reason,
      });
      setNewAmount('');
      setReason('');
      setFeedback(
        'Correction saved. Original and updated values preserved in immutable audit history.'
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6 animate-fade-slide">
      <PhotoBanner
        src={
          mode === 'discrepancies'
            ? APP_PHOTOS.discrepancyReview
            : APP_PHOTOS.correctionAudit
        }
        alt={
          mode === 'discrepancies'
            ? 'Financial discrepancy review workspace'
            : 'Audit and correction history desk'
        }
        gradientOverlayClass={
          mode === 'discrepancies'
            ? 'bg-gradient-to-r from-[#4C0519]/95 via-rose-900/85 via-red-800/75 to-amber-700/65'
            : 'bg-gradient-to-r from-[#0F172A]/95 via-purple-900/85 via-indigo-900/75 to-blue-800/65'
        }
        minHeightClass="min-h-[172px]"
      >
        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 lg:flex-row lg:items-center text-white">
          <div>
            <p className="text-sm font-bold text-amber-200">
              {mode === 'discrepancies'
                ? 'Resolve amount mismatches, missing receipts, duplicate flags, and member disputes transparently'
                : 'Financial entries are never silently overwritten; every adjustment preserves full history'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
              {mode === 'discrepancies'
                ? 'Discrepancy Resolution Centre'
                : 'Immutable Correction & Approval History'}
            </h2>
          </div>

          {mode === 'discrepancies' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter discrepancy type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as any)}
                className="rounded-xl border border-white/30 bg-slate-950/85 px-3.5 py-2 min-h-[42px] text-sm font-bold text-white"
              >
                <option value="all">All Types</option>
                {(Object.keys(TYPE_LABELS) as DiscrepancyRecord['type'][]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-white/15 p-1.5 text-sm backdrop-blur-xs">
                {(
                  ['all', 'open', 'clarification_submitted', 'resolved', 'dismissed'] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-3.5 py-2 min-h-[38px] capitalize font-bold whitespace-nowrap transition-all ${
                      statusFilter === st
                        ? 'bg-gradient-to-r from-amber-300 to-rose-300 text-slate-950 shadow-sm'
                        : 'text-rose-100 hover:bg-white/15'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          )}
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
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mode === 'discrepancies' ? (
        <div className="space-y-4">
          {filteredDiscrepancies.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-rose-300 bg-white p-12 text-center text-base text-slate-500">
              No discrepancies match the selected type or status filter.
            </div>
          ) : (
            filteredDiscrepancies.map((d) => {
              const linkedExpense = d.expenseId
                ? workspace.expenses.find((e) => e.id === d.expenseId)
                : undefined;
              const linkedEvidence = d.expenseId
                ? workspace.evidence.find((ev) => ev.expenseId === d.expenseId)
                : undefined;
              const linkedContribution = d.contributionId
                ? workspace.contributions.find((c) => c.id === d.contributionId)
                : undefined;
              const isExpanded = expandedId === d.id;

              const cardAccent =
                d.status === 'resolved' || d.status === 'dismissed'
                  ? 'border-emerald-200 bg-gradient-to-br from-white to-emerald-50/45'
                  : d.status === 'clarification_submitted'
                  ? 'border-amber-200 bg-gradient-to-br from-white to-amber-50/50'
                  : 'border-rose-200 bg-gradient-to-br from-white to-rose-50/50';

              return (
                <div
                  key={d.id}
                  className={`rounded-2xl border p-6 space-y-3.5 shadow-sm transition-shadow hover:shadow-md ${cardAccent}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-sm">
                      <span
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                          d.severity === 'high'
                            ? 'bg-red-100 text-red-700'
                            : d.severity === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <ShieldAlert className="h-4 w-4" />
                      </span>
                      <span className="font-bold uppercase text-slate-900">
                        {TYPE_LABELS[d.type] || d.type.replace('_', ' ')}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-xs font-bold text-indigo-900">
                        {workspace.orders.find((o) => o.id === d.orderId)?.orderCode ||
                          d.orderId}
                      </span>
                      {d.memberName && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-bold text-slate-800">{d.memberName}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold uppercase ${
                          d.status === 'resolved' || d.status === 'dismissed'
                            ? 'border-green-200 bg-green-100 text-green-900'
                            : d.status === 'clarification_submitted'
                            ? 'border-amber-200 bg-amber-100 text-amber-900'
                            : 'border-red-200 bg-red-100 text-red-900'
                        }`}
                      >
                        {d.status === 'resolved' || d.status === 'dismissed' ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : d.status === 'clarification_submitted' ? (
                          <Clock className="h-3.5 w-3.5" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5" />
                        )}
                        {d.status.replace('_', ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : d.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 min-h-[38px] text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        {isExpanded ? (
                          <>
                            Hide Details <ChevronUp className="h-4 w-4" />
                          </>
                        ) : (
                          <>
                            View Details <ChevronDown className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-base font-semibold text-slate-900">{d.description}</p>
                  <p className="text-sm text-slate-700">
                    <span className="font-bold text-slate-900">Required Action:</span>{' '}
                    {d.status === 'resolved' || d.status === 'dismissed'
                      ? 'No further action needed unless reopened.'
                      : d.type === 'missing_receipt'
                      ? 'Upload supporting receipt or submit explanation before settlement verification.'
                      : d.type === 'amount_mismatch'
                      ? 'Compare entered claim against receipt OCR and verify or record an auditable correction.'
                      : d.type === 'duplicate_candidate'
                      ? 'Confirm whether transaction is unique or mark duplicate.'
                      : d.type === 'member_dispute'
                      ? 'Review member clarification and record approved adjustment.'
                      : 'Review batch count documentation and approve resolution.'}
                  </p>

                  {isExpanded && (
                    <div className="rounded-xl border border-indigo-200 bg-white p-4 text-sm space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-slate-700">
                        <div>
                          <span className="font-bold text-slate-900">Severity:</span>{' '}
                          <span className="uppercase">{d.severity}</span>
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Opened:</span>{' '}
                          {new Date(d.createdAt).toLocaleDateString('en-IN')}
                        </div>
                        <div>
                          <span className="font-bold text-slate-900">Last Updated:</span>{' '}
                          {new Date(d.updatedAt).toLocaleString('en-IN')}
                        </div>
                      </div>
                      {linkedExpense && (
                        <p className="text-slate-700">
                          Linked Expense: ₹{linkedExpense.amount.toLocaleString('en-IN')} (
                          {linkedExpense.category.replace('_', ' ')}) ·{' '}
                          {linkedEvidence
                            ? `Evidence: ${linkedEvidence.fileName} (OCR ₹${linkedEvidence.ocrExtractedAmount ?? 'N/A'})`
                            : 'No receipt uploaded yet'}
                        </p>
                      )}
                      {linkedContribution && (
                        <p className="text-slate-700">
                          Linked Contribution: {linkedContribution.quantity}{' '}
                          {linkedContribution.unit} (₹
                          {linkedContribution.financialValue.toLocaleString('en-IN')})
                        </p>
                      )}
                    </div>
                  )}

                  {d.clarificationNote && (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
                      Clarification Note: {d.clarificationNote}
                    </p>
                  )}
                  {d.resolutionNote && (
                    <p
                      className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                        d.status === 'open'
                          ? 'border-rose-200 bg-rose-50 text-rose-950'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      }`}
                    >
                      Resolution Log: {d.resolutionNote}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {(linkedExpense || linkedEvidence || linkedContribution) && (
                      <button
                        type="button"
                        onClick={() => setReviewingDisc(d)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 min-h-[40px] text-sm font-bold text-indigo-900 hover:bg-indigo-100 whitespace-nowrap"
                      >
                        <FileCheck2 className="h-4 w-4" />
                        Review Evidence
                      </button>
                    )}

                    {d.status !== 'resolved' && d.status !== 'dismissed' && (
                      <button
                        type="button"
                        onClick={() => setClarifyId(clarifyId === d.id ? null : d.id)}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 min-h-[40px] text-sm font-bold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                      >
                        Submit Clarification
                      </button>
                    )}

                    {canResolve && d.status !== 'resolved' && d.status !== 'dismissed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleResolve(d.id, 'resolved')}
                          className="rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 px-4 py-2 min-h-[40px] text-sm font-bold text-white hover:brightness-105 whitespace-nowrap shadow-xs"
                        >
                          Approve Resolution
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(d.id, 'dismissed')}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2 min-h-[40px] text-sm font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Dismiss Flag
                        </button>
                      </>
                    )}

                    {canResolve &&
                      (d.status === 'clarification_submitted' ||
                        d.status === 'resolved' ||
                        d.status === 'dismissed') && (
                        <button
                          type="button"
                          onClick={() => setRejectId(rejectId === d.id ? null : d.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 min-h-[40px] text-sm font-bold text-rose-900 hover:bg-rose-100 whitespace-nowrap"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Reject Resolution
                        </button>
                      )}
                  </div>

                  {clarifyId === d.id && (
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <input
                        type="text"
                        value={clarifyText}
                        onChange={(e) => setClarifyText(e.target.value)}
                        placeholder="Explain receipt difference or batch count..."
                        className="flex-1 min-w-[240px] rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitClarification(d.id)}
                        className="rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white"
                      >
                        Send
                      </button>
                    </div>
                  )}

                  {rejectId === d.id && (
                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason for rejecting resolution & reopening..."
                        className="flex-1 min-w-[240px] rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleResolve(
                            d.id,
                            'open',
                            rejectReason ||
                              `Resolution rejected and reopened by ${session.displayName}.`
                          )
                        }
                        className="rounded-xl bg-rose-700 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white"
                      >
                        Reopen
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={`${canCorrectExpense ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-6`}>
            <div className="rounded-2xl border border-purple-200 bg-white overflow-hidden shadow-sm">
              <div className="flex items-center gap-2.5 border-b border-purple-100 bg-gradient-to-r from-purple-50 via-indigo-50 to-blue-50 px-6 py-4">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-700 to-indigo-700 text-white">
                  <History className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Correction Audit Timeline ({workspace.corrections.length})
                </h3>
              </div>
              <div className="divide-y divide-purple-50">
                {workspace.corrections.map((c, idx) => (
                  <div
                    key={c.id}
                    className={`p-5 space-y-2 ${idx % 2 === 1 ? 'bg-purple-50/25' : 'bg-white'}`}
                  >
                    <div className="flex flex-wrap items-center justify-between text-sm">
                      <span className="rounded-md bg-purple-100 px-2.5 py-0.5 text-xs font-bold uppercase text-purple-900">
                        {c.recordType.replace('_', ' ')} · {c.recordId}
                      </span>
                      <span className="font-mono text-indigo-700">
                        {new Date(c.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-base font-medium text-slate-900">
                      <span className="line-through text-rose-700 font-semibold">{c.oldValue}</span>
                      {'  →  '}
                      <span className="font-bold text-emerald-700">{c.newValue}</span>
                    </div>
                    <p className="text-sm text-slate-700">
                      <span className="font-semibold">Reason:</span> {c.reason} ·{' '}
                      <span className="font-semibold">Requested by:</span> {c.requestedBy} ·{' '}
                      <span className="font-semibold">Approved by:</span> {c.approvedBy}
                      {c.supportingEvidenceRef ? ` · Evidence: ${c.supportingEvidenceRef}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-white overflow-hidden shadow-sm">
              <div className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-emerald-50 px-6 py-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Order Approval History ({workspace.approvals.length})
                </h3>
              </div>
              <div className="divide-y divide-indigo-50">
                {workspace.approvals.map((a) => (
                  <div key={a.id} className="p-5 text-[15px] flex flex-wrap justify-between gap-4 hover:bg-indigo-50/30">
                    <div>
                      <div className="font-bold text-indigo-950 capitalize">
                        {a.approvalType.replace('_', ' ')} ·{' '}
                        {workspace.orders.find((o) => o.id === a.orderId)?.orderCode}
                      </div>
                      <p className="text-sm text-slate-700 mt-1">{a.notes}</p>
                    </div>
                    <div className="text-right shrink-0 text-sm text-slate-600">
                      <div className="font-bold text-slate-900">{a.approvedByName}</div>
                      <div className="font-mono">{a.createdAt.slice(0, 10)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {canCorrectExpense && (
            <form
              onSubmit={handleCorrectExpense}
              className="lg:col-span-4 rounded-2xl border border-purple-200 bg-gradient-to-br from-white via-purple-50/45 to-blue-50/45 p-6 space-y-4 h-fit shadow-sm"
            >
              <h3 className="font-display text-lg font-bold text-purple-950">
                Record Auditable Expense Correction
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Updates an expense while preserving both original and updated values in permanent history.
              </p>
              <select
                value={effectiveExpenseId}
                onChange={(e) => setExpenseId(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                {workspace.expenses.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    ₹{exp.amount} · {exp.category.replace('_', ' ')} ({exp.memberName} ·{' '}
                    {exp.verificationStatus})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                placeholder="New Amount ₹ (leave blank to keep)"
                className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
              />
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                <option value="verified">Mark Verified</option>
                <option value="unverified">Keep Awaiting Review</option>
                <option value="disputed">Mark Disputed</option>
              </select>
              <textarea
                rows={3}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mandatory audit reason for correction..."
                className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2.5 text-[15px]"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105 shadow-sm"
              >
                Apply &amp; Log Correction
              </button>
            </form>
          )}
        </div>
      )}

      {/* Evidence Inspection Modal for Discrepancy Review */}
      {reviewingDisc && (() => {
        const exp = reviewingDisc.expenseId
          ? workspace.expenses.find((e) => e.id === reviewingDisc.expenseId)
          : undefined;
        const ev = reviewingDisc.expenseId
          ? workspace.evidence.find((v) => v.expenseId === reviewingDisc.expenseId)
          : undefined;
        const contrib = reviewingDisc.contributionId
          ? workspace.contributions.find((c) => c.id === reviewingDisc.contributionId)
          : undefined;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-rose-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-rose-100 bg-gradient-to-r from-[#4C0519] via-rose-900 to-amber-800 px-6 py-5 text-white">
                <div>
                  <h4 className="font-display text-lg font-bold">
                    Supporting Evidence Review
                  </h4>
                  <p className="text-sm text-amber-200 mt-0.5">
                    {TYPE_LABELS[reviewingDisc.type]} ·{' '}
                    {workspace.orders.find((o) => o.id === reviewingDisc.orderId)?.orderCode ||
                      reviewingDisc.orderId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewingDisc(null)}
                  aria-label="Close evidence review"
                  className="rounded-lg p-2 text-white/80 hover:bg-white/15"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-6 space-y-4 text-[15px]">
                <p className="text-slate-900 font-medium">{reviewingDisc.description}</p>
                {exp && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                      <p className="text-sm text-amber-900 font-bold">Recorded Expense</p>
                      <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-slate-900">
                        ₹{exp.amount.toLocaleString('en-IN')}
                      </p>
                      <p className="text-sm text-slate-700 mt-1">
                        {exp.memberName} · {exp.paymentMethod.toUpperCase()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
                      <p className="text-sm text-indigo-800 font-bold">OCR Receipt Evidence</p>
                      <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-indigo-950">
                        {ev?.ocrExtractedAmount !== undefined
                          ? `₹${ev.ocrExtractedAmount.toLocaleString('en-IN')}`
                          : 'Not Uploaded'}
                      </p>
                      <p className="text-sm text-indigo-900 mt-1">
                        {ev ? `${ev.fileName} (${ev.ocrVendor || 'Vendor'})` : 'Missing receipt image'}
                      </p>
                    </div>
                  </div>
                )}
                {ev?.previewDataUrl && ev.mimeType.startsWith('image/') && (
                  <div className="rounded-xl border border-slate-200 bg-slate-100 max-h-72 flex items-center justify-center overflow-hidden">
                    <img src={ev.previewDataUrl} alt={ev.fileName} className="max-h-72 object-contain" />
                  </div>
                )}
                {contrib && (
                  <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4 space-y-1.5">
                    <p className="font-bold text-slate-900">
                      Contribution Record: {contrib.memberName}
                    </p>
                    <p className="text-sm text-slate-700">
                      {contrib.quantity} {contrib.unit} · ₹
                      {contrib.financialValue.toLocaleString('en-IN')} · Status:{' '}
                      {contrib.confirmationStatus.replace('_', ' ')}
                    </p>
                    {contrib.voiceTranscript && (
                      <p className="text-sm italic text-slate-600">&ldquo;{contrib.voiceTranscript}&rdquo;</p>
                    )}
                  </div>
                )}
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewingDisc(null)}
                    className="rounded-xl bg-gradient-to-r from-slate-900 to-indigo-900 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white"
                  >
                    Close Review
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
