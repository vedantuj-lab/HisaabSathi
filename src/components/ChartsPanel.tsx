import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MinusCircle,
  Package,
} from 'lucide-react';
import { HisaabWorkspaceState, UserRole } from '../types/hisaab.ts';

interface ChartsPanelProps {
  workspace: HisaabWorkspaceState;
  role: UserRole;
}

export const ChartsPanel: React.FC<ChartsPanelProps> = ({ workspace, role }) => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filteredOrders = useMemo(() => {
    return workspace.orders.filter((o) => {
      if (selectedOrderId !== 'all' && o.id !== selectedOrderId) return false;
      if (statusFilter !== 'all' && o.reconciliationStatus !== statusFilter)
        return false;
      return true;
    });
  }, [workspace.orders, selectedOrderId, statusFilter]);

  const orderIds = useMemo(
    () => new Set(filteredOrders.map((o) => o.id)),
    [filteredOrders]
  );

  // Expense Verification Summary (Verified = Green, Awaiting Review = Amber, Disputed = Red)
  const expenseSummary = useMemo(() => {
    const filtered = workspace.expenses.filter((e) => orderIds.has(e.orderId));
    const verified = filtered
      .filter((e) => e.verificationStatus === 'verified')
      .reduce((s, e) => s + e.amount, 0);
    const awaiting = filtered
      .filter((e) => e.verificationStatus === 'unverified')
      .reduce((s, e) => s + e.amount, 0);
    const disputed = filtered
      .filter(
        (e) =>
          e.verificationStatus === 'disputed' ||
          e.verificationStatus === 'duplicate_flagged'
      )
      .reduce((s, e) => s + e.amount, 0);

    return {
      total: Math.max(1, verified + awaiting + disputed),
      verified,
      awaiting,
      disputed,
    };
  }, [workspace.expenses, orderIds]);

  // Overall Order Status counts (Admin & Rep)
  const orderStatusCounts = useMemo(() => {
    return {
      open: filteredOrders.filter((o) => o.reconciliationStatus === 'open').length,
      inReview: filteredOrders.filter((o) => o.reconciliationStatus === 'in_review')
        .length,
      reconciled: filteredOrders.filter(
        (o) => o.reconciliationStatus === 'reconciled'
      ).length,
      closed: filteredOrders.filter((o) => o.reconciliationStatus === 'closed')
        .length,
    };
  }, [filteredOrders]);

  // Production Progress vs Quantity Difference
  const prodVsDelivery = useMemo(() => {
    return workspace.orderItems
      .filter((i) => orderIds.has(i.orderId))
      .map((i) => {
        const ord = workspace.orders.find((o) => o.id === i.orderId);
        const unrecorded = Math.max(0, i.requiredQty - i.producedQty);
        return {
          code: ord?.orderCode || i.orderId,
          required: i.requiredQty,
          accepted: i.acceptedQty,
          difference: Math.abs(i.producedQty - i.deliveredQty) + i.rejectedQty,
          unrecorded,
          delivered: i.deliveredQty,
        };
      });
  }, [workspace.orderItems, workspace.orders, orderIds]);

  // Do not show platform-wide financial analytics to ordinary members
  if (role === 'member') {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-white via-indigo-50/50 to-cyan-50/50 p-5 sm:p-6 shadow-sm">
        <div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
            {role === 'admin'
              ? 'Overall Order Status & Operational Summary (Demo)'
              : role === 'treasurer'
              ? 'Revenue & Expense Verification Summary (Demo)'
              : 'Collective Order Progress & Traceability (Demo)'}
          </h3>
          <p className="text-sm text-slate-600 mt-1">
            Consistent figures from shared order records · Filter by order or status
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter charts by order"
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="rounded-xl border border-indigo-200 bg-white px-4 py-2 min-h-[42px] text-sm font-semibold text-slate-800 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All Orders</option>
            {workspace.orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderCode} · {o.productName.slice(0, 28)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter charts by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-indigo-200 bg-white px-4 py-2 min-h-[42px] text-sm font-semibold text-slate-800 focus:border-indigo-600 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_review">Awaiting Review</option>
            <option value="reconciled">Reconciled</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-indigo-300 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-700">
            No orders match the selected filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedOrderId('all');
              setStatusFilter('all');
            }}
            className="mt-4 rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 px-5 py-2.5 min-h-[42px] text-sm font-bold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Revenue Received vs Agreed Order Value */}
          {(role === 'treasurer' || role === 'admin') && (
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-cyan-50/40 p-6 min-h-[300px] flex flex-col justify-between shadow-sm">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900 mb-5">
                  Revenue Received vs Agreed Order Value
                </h4>
                <div className="space-y-5">
                  {filteredOrders.map((o) => {
                    const maxVal = Math.max(1, o.agreedOrderValue, o.revenueReceived);
                    const agreedPct = Math.round((o.agreedOrderValue / maxVal) * 100);
                    const receivedPct = Math.round((o.revenueReceived / maxVal) * 100);
                    return (
                      <div key={o.id} className="space-y-2">
                        <div className="flex flex-wrap justify-between gap-2 text-sm">
                          <span className="font-bold text-blue-950">{o.orderCode}</span>
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            Received ₹{o.revenueReceived.toLocaleString('en-IN')} / Agreed ₹
                            {o.agreedOrderValue.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div
                            className="h-3.5 w-full rounded-full bg-slate-200/75 overflow-hidden"
                            title={`Agreed Order Value: ₹${o.agreedOrderValue.toLocaleString('en-IN')}`}
                          >
                            <div
                              className="h-full rounded-full bg-blue-600 transition-all duration-300"
                              style={{ width: `${agreedPct}%` }}
                            />
                          </div>
                          <div
                            className="h-3.5 w-full rounded-full bg-slate-200/75 overflow-hidden"
                            title={`Revenue Received: ₹${o.revenueReceived.toLocaleString('en-IN')}`}
                          >
                            <div
                              className="h-full rounded-full bg-cyan-500 transition-all duration-300"
                              style={{ width: `${receivedPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-blue-100 flex flex-wrap items-center gap-5 text-sm text-slate-700">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-blue-600" />
                  Agreed Order Value
                </span>
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-cyan-500" />
                  Revenue Received
                </span>
              </div>
            </div>
          )}

          {/* Expense Verification Summary (Treasurer) */}
          {role === 'treasurer' && (
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/35 to-amber-50/35 p-6 min-h-[300px] flex flex-col justify-between shadow-sm">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900 mb-5">
                  Expense Verification Summary
                </h4>
                <div className="space-y-5">
                  {[
                    {
                      label: 'Verified Expenses',
                      amount: expenseSummary.verified,
                      color: 'bg-green-600',
                      icon: CheckCircle2,
                      textCls: 'text-green-800',
                    },
                    {
                      label: 'Awaiting Review (Unverified)',
                      amount: expenseSummary.awaiting,
                      color: 'bg-amber-500',
                      icon: Clock,
                      textCls: 'text-amber-800',
                    },
                    {
                      label: 'Disputed / Duplicate Flagged',
                      amount: expenseSummary.disputed,
                      color: 'bg-red-600',
                      icon: AlertCircle,
                      textCls: 'text-red-800',
                    },
                  ].map((row) => {
                    const Icon = row.icon;
                    const pct = Math.round((row.amount / expenseSummary.total) * 100);
                    return (
                      <div key={row.label} className="space-y-2">
                        <div className="flex flex-wrap justify-between gap-2 text-sm">
                          <span className={`inline-flex items-center gap-2 font-bold ${row.textCls}`}>
                            <Icon className="h-4 w-4 shrink-0" />
                            {row.label}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-slate-900">
                            ₹{row.amount.toLocaleString('en-IN')} ({pct}%)
                          </span>
                        </div>
                        <div
                          className="h-4 w-full rounded-full bg-slate-200/75 overflow-hidden"
                          title={`${row.label}: ₹${row.amount.toLocaleString('en-IN')} (${pct}%)`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${row.color}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-emerald-100 flex flex-wrap items-center gap-5 text-sm text-slate-700">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-green-600" />
                  Verified
                </span>
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-amber-500" />
                  Awaiting Review
                </span>
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-red-600" />
                  Disputed
                </span>
              </div>
            </div>
          )}

          {/* Overall Order Status Breakdown (Admin) */}
          {role === 'admin' && (
            <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-white via-violet-50/35 to-emerald-50/35 p-6 min-h-[300px] flex flex-col justify-between shadow-sm">
              <div>
                <h4 className="font-display text-lg font-bold text-slate-900 mb-5">
                  Overall Order Reconciliation Status
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-4">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-700">
                      <MinusCircle className="h-4 w-4 text-slate-500" /> Not Recorded / Open
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-slate-900">
                      {orderStatusCounts.open}
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50 p-4">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-amber-900">
                      <Clock className="h-4 w-4 text-amber-600" /> Awaiting Review
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-amber-950">
                      {orderStatusCounts.inReview}
                    </div>
                  </div>
                  <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 to-fuchsia-50 p-4">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-purple-900">
                      <Package className="h-4 w-4 text-purple-700" /> Pending Approval
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-purple-950">
                      {orderStatusCounts.reconciled}
                    </div>
                  </div>
                  <div className="rounded-xl border border-green-200 bg-gradient-to-br from-green-50 to-emerald-50 p-4">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-green-900">
                      <CheckCircle2 className="h-4 w-4 text-green-700" /> Closed
                    </div>
                    <div className="mt-2 font-mono tabular-nums text-3xl font-bold text-green-950">
                      {orderStatusCounts.closed}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-violet-100 flex flex-wrap items-center gap-5 text-sm text-slate-700">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-green-600" />
                  Approved / Closed
                </span>
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-amber-500" />
                  Awaiting Review
                </span>
                <span className="inline-flex items-center gap-2 font-semibold">
                  <span className="h-3 w-3 rounded-sm bg-purple-600" />
                  Pending Final Closure
                </span>
              </div>
            </div>
          )}

          {/* Group Representative: Compact Order Progress & Production Traceability */}
          {role === 'representative' && (
            <>
              <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/35 to-orange-50/35 p-6 min-h-[300px] flex flex-col justify-between shadow-sm">
                <div>
                  <h4 className="font-display text-lg font-bold text-slate-900 mb-5">
                    Production &amp; Acceptance Traceability
                  </h4>
                  <div className="space-y-5">
                    {prodVsDelivery.map((row) => {
                      const maxQ = Math.max(
                        1,
                        row.required,
                        row.accepted + row.difference
                      );
                      const accPct = Math.round((row.accepted / maxQ) * 100);
                      const diffPct = Math.round((row.difference / maxQ) * 100);
                      const unrecPct = Math.round((row.unrecorded / maxQ) * 100);
                      return (
                        <div key={row.code} className="space-y-2">
                          <div className="flex flex-wrap justify-between gap-2 text-sm">
                            <span className="font-bold text-purple-950">{row.code}</span>
                            <span className="font-mono tabular-nums text-slate-700 font-medium">
                              Accepted {row.accepted} · Diff {row.difference} · Target{' '}
                              {row.required}
                            </span>
                          </div>
                          <div className="flex h-4 w-full rounded-full bg-slate-200/75 overflow-hidden">
                            <div
                              className="bg-green-600 transition-all duration-300"
                              style={{ width: `${accPct}%` }}
                              title={`Accepted: ${row.accepted}`}
                            />
                            <div
                              className="bg-orange-500 transition-all duration-300"
                              style={{ width: `${diffPct}%` }}
                              title={`Quantity Difference: ${row.difference}`}
                            />
                            <div
                              className="bg-slate-400 transition-all duration-300"
                              style={{ width: `${unrecPct}%` }}
                              title={`Not Yet Recorded: ${row.unrecorded}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-emerald-100 flex flex-wrap items-center gap-5 text-sm text-slate-700">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-green-600" />
                    Accepted
                  </span>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-orange-500" />
                    Quantity Difference
                  </span>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-slate-400" />
                    Not Yet Recorded
                  </span>
                </div>
              </div>

              <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-white via-purple-50/35 to-rose-50/35 p-6 min-h-[300px] flex flex-col justify-between shadow-sm">
                <div>
                  <h4 className="font-display text-lg font-bold text-slate-900 mb-5">
                    Approval &amp; Confirmation Readiness
                  </h4>
                  <div className="space-y-3.5">
                    {filteredOrders.map((o) => {
                      const pendingCount = workspace.contributions.filter(
                        (c) =>
                          c.orderId === o.id && c.confirmationStatus === 'pending'
                      ).length;
                      const disputedCount = workspace.contributions.filter(
                        (c) =>
                          c.orderId === o.id && c.confirmationStatus === 'disputed'
                      ).length;
                      const confirmedCount = workspace.contributions.filter(
                        (c) =>
                          c.orderId === o.id && c.confirmationStatus === 'confirmed'
                      ).length;
                      return (
                        <div
                          key={o.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-200/80 bg-white px-4 py-3.5 text-sm shadow-xs"
                        >
                          <span className="font-bold text-purple-950">
                            {o.orderCode}
                          </span>
                          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums font-bold">
                            <span className="inline-flex items-center gap-1.5 text-green-700">
                              <CheckCircle2 className="h-4 w-4" /> {confirmedCount} Approved
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-purple-700">
                              <Clock className="h-4 w-4" /> {pendingCount} Pending
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-red-700">
                              <AlertCircle className="h-4 w-4" /> {disputedCount} Disputed
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-purple-100 flex flex-wrap items-center gap-5 text-sm text-slate-700">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-green-600" />
                    Approved
                  </span>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-purple-600" />
                    Pending Approval
                  </span>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-sm bg-red-600" />
                    Disputed
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
