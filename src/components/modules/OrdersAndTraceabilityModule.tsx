import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  FileSpreadsheet,
  Filter,
  Mic,
  PackagePlus,
  Search,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { APP_PHOTOS, PhotoBanner } from '../PhotoBanner.tsx';
import { apiClient } from '../../services/apiClient.ts';
import {
  AuthSession,
  CollectiveOrder,
  HisaabWorkspaceState,
} from '../../types/hisaab.ts';

interface Props {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  mode: 'orders' | 'contributions' | 'confirmations' | 'traceability';
  onRefresh: () => Promise<void>;
}

type ContribFilter = 'all' | 'pending' | 'confirmed' | 'disputed';

export const OrdersAndTraceabilityModule: React.FC<Props> = ({
  session,
  workspace,
  mode,
  onRefresh,
}) => {
  const [selectedOrderId, setSelectedOrderId] = useState(
    workspace.orders[0]?.id || 'ord_hs_024'
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Order search & status filter
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | 'open' | 'in_review' | 'reconciled' | 'closed'
  >('all');

  // Edit Order modal / panel state
  const [editingOrder, setEditingOrder] = useState<CollectiveOrder | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editCustomerRef, setEditCustomerRef] = useState('');
  const [editRequiredQty, setEditRequiredQty] = useState('');
  const [editAgreedValue, setEditAgreedValue] = useState('');
  const [editRevenueReceived, setEditRevenueReceived] = useState('');
  const [editDeliveryStatus, setEditDeliveryStatus] = useState<
    'pending' | 'in_production' | 'delivered' | 'partial'
  >('in_production');

  // New Order Form (Representative)
  const [orderCode, setOrderCode] = useState('HS-029');
  const [productName, setProductName] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [requiredQuantity, setRequiredQuantity] = useState('120');
  const [unit, setUnit] = useState('boxes');
  const [agreedOrderValue, setAgreedOrderValue] = useState('16000');
  const [revenueReceived, setRevenueReceived] = useState('16000');

  // Contribution filter & form
  const [contribFilter, setContribFilter] = useState<ContribFilter>(
    mode === 'confirmations' ? 'pending' : 'all'
  );
  const [contribMemberId, setContribMemberId] = useState(
    session.memberId || workspace.members[0]?.id || 'mem_priya'
  );
  const [contribType, setContribType] = useState<
    'production' | 'raw_material' | 'cash_advance' | 'packaging_labor'
  >('production');
  const [contribQty, setContribQty] = useState('');
  const [contribVal, setContribVal] = useState('');

  // Dispute / Correction state
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [disputeMode, setDisputeMode] = useState<'disputed' | 'correction_requested'>('disputed');
  const [disputeNote, setDisputeNote] = useState('');

  // Traceability edit state
  const activeItem = workspace.orderItems.find((i) => i.orderId === selectedOrderId);
  const [producedQty, setProducedQty] = useState('');
  const [acceptedQty, setAcceptedQty] = useState('');
  const [rejectedQty, setRejectedQty] = useState('');
  const [deliveredQty, setDeliveredQty] = useState('');
  const [traceNote, setTraceNote] = useState('');

  useEffect(() => {
    setContribFilter(mode === 'confirmations' ? 'pending' : 'all');
  }, [mode]);

  const selectedOrder =
    workspace.orders.find((o) => o.id === selectedOrderId) || workspace.orders[0];

  const openEditOrder = (order: CollectiveOrder) => {
    setEditingOrder(order);
    setEditProductName(order.productName);
    setEditCustomerRef(order.customerRef);
    setEditRequiredQty(String(order.requiredQuantity));
    setEditAgreedValue(String(order.agreedOrderValue));
    setEditRevenueReceived(String(order.revenueReceived));
    setEditDeliveryStatus(order.deliveryStatus);
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setError(null);
    setFeedback(null);
    try {
      await apiClient.updateOrder(editingOrder.id, {
        productName: editProductName,
        customerRef: editCustomerRef,
        requiredQuantity: Number(editRequiredQty),
        agreedOrderValue: Number(editAgreedValue),
        revenueReceived: Number(editRevenueReceived),
        deliveryStatus: editDeliveryStatus,
      });
      setFeedback(`Order ${editingOrder.orderCode} updated and logged in audit trail.`);
      setEditingOrder(null);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiClient.createOrder({
        orderCode,
        productName,
        customerRef,
        requiredQuantity: Number(requiredQuantity),
        unit,
        agreedOrderValue: Number(agreedOrderValue),
        revenueReceived: Number(revenueReceived),
      });
      setProductName('');
      setCustomerRef('');
      setFeedback(`Collective order ${orderCode} created.`);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      setError('CSV must contain a header row and at least one order row.');
      return;
    }
    const cols = lines[1].split(',').map((s) => s.trim());
    try {
      await apiClient.createOrder({
        orderCode: cols[0] || `HS-${Math.floor(100 + Math.random() * 800)}`,
        productName: cols[1] || 'Imported Collective Order',
        customerRef: cols[2] || 'CSV Buyer',
        requiredQuantity: Number(cols[3] || 100),
        unit: cols[4] || 'units',
        agreedOrderValue: Number(cols[5] || 10000),
        revenueReceived: Number(cols[6] || 10000),
      });
      setFeedback(`Imported order ${cols[0] || ''} from CSV.`);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiClient.recordContribution({
        orderId: selectedOrderId,
        memberId: session.role === 'member' ? session.memberId : contribMemberId,
        contributionType: contribType,
        quantity: Number(contribQty),
        unit: workspace.orders.find((o) => o.id === selectedOrderId)?.unit || 'boxes',
        financialValue: Number(contribVal || 0),
        idempotencyKey: `ui_con_${Date.now()}`,
      });
      setContribQty('');
      setContribVal('');
      setFeedback('Contribution recorded and queued for member confirmation.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleConfirm = async (
    id: string,
    response: 'confirmed' | 'disputed' | 'correction_requested'
  ) => {
    setError(null);
    setFeedback(null);
    try {
      await apiClient.confirmContribution(id, {
        response,
        proposedCorrection: response === 'confirmed' ? undefined : disputeNote,
      });
      setDisputingId(null);
      setDisputeNote('');
      setFeedback(
        response === 'confirmed'
          ? 'Contribution confirmed.'
          : response === 'correction_requested'
          ? 'Correction request logged for Representative review.'
          : 'Dispute logged and forwarded for Representative & Treasurer review.'
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveTraceability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    setError(null);
    try {
      await apiClient.updateTraceability(selectedOrderId, {
        producedQty: producedQty ? Number(producedQty) : activeItem.producedQty,
        acceptedQty: acceptedQty ? Number(acceptedQty) : activeItem.acceptedQty,
        rejectedQty: rejectedQty ? Number(rejectedQty) : activeItem.rejectedQty,
        deliveredQty: deliveredQty ? Number(deliveredQty) : activeItem.deliveredQty,
        notes: traceNote || activeItem.notes,
      });
      setFeedback('Production and delivery traceability updated with audit trail.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const bannerConfig = {
    orders: {
      title: 'Collective Order Management',
      sub: 'Manage shared buyer orders, agreed contract values, and actual buyer receipts',
      photo: APP_PHOTOS.collectiveOrders,
      grad: 'bg-gradient-to-r from-[#0F172A]/95 via-blue-900/85 via-indigo-800/75 to-cyan-700/65',
      subColor: 'text-cyan-200',
    },
    contributions: {
      title: 'Contributions & Member Confirmations',
      sub: 'Record member production inputs and track confirmation status before settlement',
      photo: APP_PHOTOS.contributionsWeighing,
      grad: 'bg-gradient-to-r from-[#052E16]/95 via-emerald-900/85 via-teal-800/75 to-amber-700/65',
      subColor: 'text-amber-200',
    },
    confirmations: {
      title: 'Contributions & Member Confirmations',
      sub: 'Members verify recorded quantities and flag discrepancies before payout approval',
      photo: APP_PHOTOS.confirmationsMeeting,
      grad: 'bg-gradient-to-r from-[#134E4A]/95 via-emerald-900/85 via-purple-900/75 to-pink-800/65',
      subColor: 'text-amber-200',
    },
    traceability: {
      title: 'Production-to-Delivery Traceability',
      sub: 'Track produced, accepted, rejected, and delivered quantities with neutral variance notes',
      photo: APP_PHOTOS.productionQuality,
      grad: 'bg-gradient-to-r from-[#0F172A]/95 via-emerald-900/85 via-amber-800/75 to-orange-700/65',
      subColor: 'text-amber-200',
    },
  }[mode];

  const filteredOrders = workspace.orders.filter((o) => {
    const q = orderSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.orderCode.toLowerCase().includes(q) ||
      o.productName.toLowerCase().includes(q) ||
      o.customerRef.toLowerCase().includes(q);
    const matchesStatus =
      orderStatusFilter === 'all' || o.reconciliationStatus === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  const orderContribs = workspace.contributions.filter((c) => c.orderId === selectedOrderId);

  const canCreateOrder = session.role === 'representative';
  const canEditOrder = session.role === 'representative' || session.role === 'admin';

  // Compute selected order summary metrics
  const selectedOrderExpenses = workspace.expenses.filter((e) => e.orderId === selectedOrderId);
  const selectedVerifiedTotal = selectedOrderExpenses
    .filter((e) => e.verificationStatus === 'verified')
    .reduce((s, e) => s + e.amount, 0);
  const selectedOpenDiscrepancies = workspace.discrepancies.filter(
    (d) =>
      d.orderId === selectedOrderId &&
      (d.status === 'open' || d.status === 'clarification_submitted')
  ).length;

  return (
    <div className="space-y-6 animate-fade-slide">
      <PhotoBanner
        src={bannerConfig.photo}
        alt={bannerConfig.title}
        gradientOverlayClass={bannerConfig.grad}
        minHeightClass="min-h-[172px]"
      >
        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 sm:flex-row sm:items-center text-white">
          <div>
            <p className={`text-sm font-bold ${bannerConfig.subColor}`}>{bannerConfig.sub}</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
              {bannerConfig.title}
            </h2>
          </div>
          <select
            aria-label="Active Order Selector"
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="rounded-xl border border-white/30 bg-slate-950/90 px-4 py-2.5 min-h-[44px] text-sm font-bold text-white shadow-sm focus:border-amber-300 focus:outline-none"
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

      {mode === 'orders' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div
              className={`${
                canCreateOrder ? 'lg:col-span-8' : 'lg:col-span-12'
              } rounded-2xl border border-indigo-200 bg-white overflow-hidden shadow-sm`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-indigo-100 bg-gradient-to-r from-white via-blue-50/50 to-indigo-50/40 px-6 py-5">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Collective Orders ({filteredOrders.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-indigo-500" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search code, product, buyer..."
                      className="rounded-xl border border-indigo-200 bg-white pl-9 pr-3.5 py-2 min-h-[42px] text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 min-h-[42px] text-sm">
                    <Filter className="h-4 w-4 text-indigo-600" />
                    <select
                      aria-label="Filter orders by status"
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value as any)}
                      className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      <option value="open">Open</option>
                      <option value="in_review">In Review</option>
                      <option value="reconciled">Reconciled</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  {canCreateOrder && (
                    <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-purple-300 bg-gradient-to-r from-blue-50 to-purple-50 px-4 py-2 min-h-[42px] text-sm font-bold text-purple-900 hover:from-blue-100 hover:to-purple-100 whitespace-nowrap shrink-0 transition-colors">
                      <FileSpreadsheet className="h-4 w-4 text-purple-700" />
                      Import CSV
                      <input
                        type="file"
                        accept=".csv"
                        onChange={handleCsvImport}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[15px]">
                  <thead className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white text-sm">
                    <tr>
                      <th className="px-4 py-3.5 font-bold">Order ID</th>
                      <th className="px-4 py-3.5 font-bold">Product &amp; Buyer</th>
                      <th className="px-4 py-3.5 font-bold text-right">Qty</th>
                      <th className="px-4 py-3.5 font-bold text-right">Agreed Value</th>
                      <th className="px-4 py-3.5 font-bold text-right">Received</th>
                      <th className="px-4 py-3.5 font-bold">Delivery</th>
                      <th className="px-4 py-3.5 font-bold">Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-100/70">
                    {filteredOrders.map((o, idx) => (
                      <tr
                        key={o.id}
                        onClick={() => setSelectedOrderId(o.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedOrderId === o.id
                            ? 'bg-gradient-to-r from-blue-50 via-indigo-50/70 to-cyan-50/50'
                            : idx % 2 === 1
                            ? 'bg-slate-50/60 hover:bg-blue-50/40'
                            : 'bg-white hover:bg-blue-50/40'
                        }`}
                      >
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-lg bg-blue-100 px-2.5 py-1 font-mono text-sm font-bold text-blue-900">
                            {o.orderCode}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="font-bold text-slate-900">{o.productName}</div>
                          <div className="text-sm text-slate-600">{o.customerRef}</div>
                        </td>
                        <td className="px-4 py-4 text-right font-mono tabular-nums font-medium text-slate-800">
                          {o.requiredQuantity} {o.unit}
                        </td>
                        <td className="px-4 py-4 text-right font-mono tabular-nums font-bold text-blue-900">
                          ₹{o.agreedOrderValue.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-4 text-right font-mono tabular-nums font-bold text-teal-800">
                          ₹{o.revenueReceived.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-800">
                            {o.deliveryStatus.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold capitalize ${
                              o.reconciliationStatus === 'closed' ||
                              o.reconciliationStatus === 'reconciled'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : o.reconciliationStatus === 'in_review'
                                ? 'border-amber-200 bg-amber-50 text-amber-900'
                                : 'border-blue-200 bg-blue-50 text-blue-800'
                            }`}
                          >
                            {o.reconciliationStatus === 'closed' ||
                            o.reconciliationStatus === 'reconciled' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" />
                            )}
                            {o.reconciliationStatus.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredOrders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                          No orders match the active search or status filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {canCreateOrder && (
              <form
                onSubmit={handleCreateOrder}
                className="lg:col-span-4 rounded-2xl border border-purple-200 bg-gradient-to-br from-white via-indigo-50/40 to-purple-50/50 p-6 space-y-4 h-fit shadow-sm"
              >
                <div className="flex items-center gap-2.5 text-indigo-950">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-sm">
                    <PackagePlus className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="font-display text-lg font-bold">Create Collective Order</h3>
                </div>
                <input
                  type="text"
                  required
                  value={orderCode}
                  onChange={(e) => setOrderCode(e.target.value)}
                  placeholder="Order Code (e.g. HS-029)"
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-purple-600 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Product Name (e.g. Millet Laddu Boxes)"
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-purple-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={customerRef}
                  onChange={(e) => setCustomerRef(e.target.value)}
                  placeholder="Customer Reference / PO"
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-purple-600 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min="1"
                    required
                    value={requiredQuantity}
                    onChange={(e) => setRequiredQuantity(e.target.value)}
                    placeholder="Required Qty"
                    className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono focus:border-purple-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Unit (boxes)"
                    className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-purple-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min="1"
                    required
                    value={agreedOrderValue}
                    onChange={(e) => setAgreedOrderValue(e.target.value)}
                    placeholder="Agreed ₹"
                    className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono focus:border-purple-600 focus:outline-none"
                  />
                  <input
                    type="number"
                    min="0"
                    required
                    value={revenueReceived}
                    onChange={(e) => setRevenueReceived(e.target.value)}
                    placeholder="Received ₹"
                    className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono focus:border-purple-600 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 via-purple-600 to-fuchsia-600 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
                >
                  Create Order
                </button>
              </form>
            )}
          </div>

          {/* Selected Order Summary & Edit Panel */}
          {selectedOrder && (
            <div className="rounded-2xl border border-indigo-200 bg-white p-6 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-indigo-700">
                    Selected Order Summary · {selectedOrder.orderCode}
                  </p>
                  <h4 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                    {selectedOrder.productName} ({selectedOrder.customerRef})
                  </h4>
                </div>
                {canEditOrder && selectedOrder.reconciliationStatus !== 'closed' && (
                  <button
                    type="button"
                    onClick={() => openEditOrder(selectedOrder)}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-blue-50 px-4 py-2.5 min-h-[42px] text-sm font-bold text-indigo-900 hover:from-indigo-100 hover:to-blue-100 whitespace-nowrap transition-colors"
                  >
                    <Edit3 className="h-4 w-4 text-indigo-700" />
                    Edit Order Details
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 via-indigo-50/70 to-white p-4 shadow-sm">
                  <div className="text-sm font-semibold text-blue-900">Agreed Order Value</div>
                  <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-blue-950">
                    ₹{selectedOrder.agreedOrderValue.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-200 bg-gradient-to-br from-cyan-50 via-sky-50/70 to-white p-4 shadow-sm">
                  <div className="text-sm font-semibold text-cyan-900">Revenue Received</div>
                  <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-cyan-950">
                    ₹{selectedOrder.revenueReceived.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white p-4 shadow-sm">
                  <div className="text-sm font-semibold text-emerald-900">Verified Expenses</div>
                  <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-emerald-950">
                    ₹{selectedVerifiedTotal.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-xl border border-rose-200 bg-gradient-to-br from-rose-50 via-pink-50/70 to-white p-4 shadow-sm">
                  <div className="text-sm font-semibold text-rose-900">Open Discrepancies</div>
                  <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-rose-700">
                    {selectedOpenDiscrepancies}
                  </div>
                </div>
                <div className="rounded-xl border border-purple-200 bg-gradient-to-br from-purple-50 via-fuchsia-50/70 to-white p-4 shadow-sm">
                  <div className="flex items-center justify-between text-sm font-semibold text-purple-900">
                    <span>Participating Members</span>
                    <Users className="h-4 w-4 text-purple-700" />
                  </div>
                  <div className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-purple-950">
                    {selectedOrder.associatedMemberIds.length}
                  </div>
                </div>
              </div>

              {editingOrder && editingOrder.id === selectedOrder.id && (
                <form
                  onSubmit={handleUpdateOrder}
                  className="rounded-2xl border border-indigo-300 bg-gradient-to-br from-blue-50/70 via-indigo-50/60 to-purple-50/50 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="font-display text-base font-bold text-indigo-950">
                      Edit Order {editingOrder.orderCode}
                    </h5>
                    <button
                      type="button"
                      onClick={() => setEditingOrder(null)}
                      className="text-sm font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={editProductName}
                      onChange={(e) => setEditProductName(e.target.value)}
                      placeholder="Product Name"
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                    />
                    <input
                      type="text"
                      value={editCustomerRef}
                      onChange={(e) => setEditCustomerRef(e.target.value)}
                      placeholder="Buyer / PO"
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                    />
                    <select
                      value={editDeliveryStatus}
                      onChange={(e) => setEditDeliveryStatus(e.target.value as any)}
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_production">In Production</option>
                      <option value="partial">Partial Delivery</option>
                      <option value="delivered">Delivered</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      required
                      value={editRequiredQty}
                      onChange={(e) => setEditRequiredQty(e.target.value)}
                      placeholder="Required Qty"
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                    />
                    <input
                      type="number"
                      min="1"
                      required
                      value={editAgreedValue}
                      onChange={(e) => setEditAgreedValue(e.target.value)}
                      placeholder="Agreed Value ₹"
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                    />
                    <input
                      type="number"
                      min="0"
                      required
                      value={editRevenueReceived}
                      onChange={(e) => setEditRevenueReceived(e.target.value)}
                      placeholder="Revenue Received ₹"
                      className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-700 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white shadow-sm hover:opacity-95"
                  >
                    Save Order Changes
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {(mode === 'contributions' || mode === 'confirmations') && (() => {
        const awaitingList = orderContribs.filter((c) => c.confirmationStatus === 'pending');
        const confirmedList = orderContribs.filter((c) => c.confirmationStatus === 'confirmed');
        const disputedList = orderContribs.filter(
          (c) => c.confirmationStatus === 'disputed' || c.confirmationStatus === 'corrected'
        );

        const sections: {
          key: 'pending' | 'confirmed' | 'disputed';
          title: string;
          emptyMsg: string;
          cardBorderCls: string;
          headerCls: string;
          items: typeof orderContribs;
        }[] = [
          {
            key: 'pending',
            title: 'Awaiting Confirmation',
            emptyMsg: 'No contributions awaiting member confirmation.',
            cardBorderCls: 'border-amber-200',
            headerCls:
              'bg-gradient-to-r from-amber-50 via-yellow-50/80 to-orange-50/70 border-amber-200 text-amber-950',
            items: awaitingList,
          },
          {
            key: 'confirmed',
            title: 'Confirmed',
            emptyMsg: 'No confirmed contributions yet for this order.',
            cardBorderCls: 'border-emerald-200',
            headerCls:
              'bg-gradient-to-r from-emerald-50 via-teal-50/80 to-cyan-50/60 border-emerald-200 text-emerald-950',
            items: confirmedList,
          },
          {
            key: 'disputed',
            title: 'Disputed',
            emptyMsg: 'No disputed contributions for this order.',
            cardBorderCls: 'border-rose-200',
            headerCls:
              'bg-gradient-to-r from-rose-50 via-pink-50/80 to-orange-50/60 border-rose-200 text-rose-950',
            items: disputedList,
          },
        ];

        const visibleSections =
          contribFilter === 'all'
            ? sections
            : sections.filter((s) => s.key === contribFilter);

        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-gradient-to-r from-white via-emerald-50/40 to-teal-50/40 px-6 py-4 shadow-sm">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Order {selectedOrder?.orderCode} Contributions ({orderContribs.length})
                </h3>
                <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100/90 p-1.5 text-sm">
                  {(
                    [
                      {
                        id: 'all',
                        label: 'All Sections',
                        activeCls: 'bg-gradient-to-r from-slate-900 to-blue-900 text-white shadow-sm',
                      },
                      {
                        id: 'pending',
                        label: `Awaiting Confirmation (${awaitingList.length})`,
                        activeCls: 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-sm',
                      },
                      {
                        id: 'confirmed',
                        label: `Confirmed (${confirmedList.length})`,
                        activeCls: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm',
                      },
                      {
                        id: 'disputed',
                        label: `Disputed (${disputedList.length})`,
                        activeCls: 'bg-gradient-to-r from-rose-600 to-pink-600 text-white shadow-sm',
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setContribFilter(tab.id)}
                      className={`rounded-lg px-3.5 py-2 min-h-[38px] font-bold whitespace-nowrap transition-all ${
                        contribFilter === tab.id
                          ? tab.activeCls
                          : 'text-slate-700 hover:text-slate-950 hover:bg-white/70'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleSections.map((sec) => (
                <div
                  key={sec.key}
                  className={`rounded-2xl border ${sec.cardBorderCls} bg-white overflow-hidden shadow-sm`}
                >
                  <div
                    className={`flex items-center justify-between border-b px-6 py-3.5 text-sm font-bold ${sec.headerCls}`}
                  >
                    <span>
                      {sec.title} ({sec.items.length})
                    </span>
                    <span className="font-mono text-sm opacity-90">
                      {selectedOrder?.orderCode}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {sec.items.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-500">
                        {sec.emptyMsg}
                      </p>
                    ) : (
                      sec.items.map((c, idx) => (
                        <div
                          key={c.id}
                          className={`flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                            idx % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2.5 text-base font-bold text-slate-900">
                              <span>{c.memberName}</span>
                              <span className="text-slate-400">·</span>
                              <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-sm tabular-nums text-emerald-900">
                                {c.quantity} {c.unit}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono tabular-nums text-blue-900">
                                ₹{c.financialValue.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <p className="mt-2 text-sm text-slate-600 flex flex-wrap items-center gap-2">
                              <span className="font-mono text-slate-800 font-semibold">
                                {selectedOrder?.orderCode}
                              </span>
                              <span>·</span>
                              <span className="capitalize font-medium text-purple-900">
                                {c.contributionType.replace('_', ' ')}
                              </span>
                              <span>·</span>
                              <span>{c.date}</span>
                              <span>·</span>
                              {c.confirmationStatus === 'confirmed' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Confirmed
                                </span>
                              ) : c.confirmationStatus === 'disputed' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                                  <XCircle className="h-3.5 w-3.5" />
                                  Disputed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                                  <Clock className="h-3.5 w-3.5" />
                                  Awaiting Confirmation
                                </span>
                              )}
                            </p>
                            {c.voiceTranscript && (
                              <p className="mt-2 rounded-lg border border-purple-100 bg-purple-50/70 px-3 py-1.5 text-sm italic text-purple-950">
                                Voice note: &ldquo;{c.voiceTranscript}&rdquo;
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            {c.confirmationStatus !== 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => handleConfirm(c.id, 'confirmed')}
                                className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 min-h-[40px] text-sm font-bold text-white shadow-sm hover:opacity-95 whitespace-nowrap"
                              >
                                Confirm Entry
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setDisputingId(c.id);
                                setDisputeMode('correction_requested');
                              }}
                              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 min-h-[40px] text-sm font-bold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                            >
                              Request Correction
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDisputingId(c.id);
                                setDisputeMode('disputed');
                              }}
                              className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 min-h-[40px] text-sm font-bold text-rose-900 hover:bg-rose-100 whitespace-nowrap"
                            >
                              Dispute
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}

              {disputingId && (
                <div className="rounded-2xl border border-rose-300 bg-gradient-to-br from-rose-50 via-pink-50/60 to-amber-50/40 p-5 space-y-3 shadow-sm">
                  <p className="text-sm font-bold text-rose-950">
                    {disputeMode === 'correction_requested'
                      ? 'Request Quantity or Value Correction'
                      : 'Submit Member Dispute'}
                  </p>
                  <input
                    type="text"
                    value={disputeNote}
                    onChange={(e) => setDisputeNote(e.target.value)}
                    placeholder="Describe the difference (e.g. Produced 38 boxes instead of 32)"
                    className="w-full rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                  />
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleConfirm(disputingId, disputeMode)}
                      className="rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-4 py-2 min-h-[42px] text-sm font-bold text-white shadow-sm hover:opacity-95"
                    >
                      {disputeMode === 'correction_requested'
                        ? 'Send Correction Request'
                        : 'Submit Dispute'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisputingId(null)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 min-h-[42px] text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={handleCreateContribution}
              className="lg:col-span-4 rounded-2xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/50 p-6 space-y-4 h-fit shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm">
                  <Sparkles className="h-4.5 w-4.5" />
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Record Contribution
                </h3>
              </div>
              <p className="rounded-xl border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-sm text-purple-950 flex items-center gap-2 font-medium">
                <Mic className="h-4 w-4 text-purple-700 shrink-0" />
                Prefer speaking? Use the Voice Assistant button in the sidebar or corner.
              </p>
              {session.role !== 'member' && (
                <select
                  value={contribMemberId}
                  onChange={(e) => setContribMemberId(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                >
                  {workspace.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={contribType}
                onChange={(e) => setContribType(e.target.value as any)}
                className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                <option value="production">Production Units</option>
                <option value="raw_material">Raw Material Supply</option>
                <option value="packaging_labor">Packaging &amp; Labour</option>
                <option value="cash_advance">Cash Advance</option>
              </select>
              <input
                type="number"
                min="1"
                required
                value={contribQty}
                onChange={(e) => setContribQty(e.target.value)}
                placeholder="Quantity (e.g. 25)"
                className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
              />
              <input
                type="number"
                min="0"
                value={contribVal}
                onChange={(e) => setContribVal(e.target.value)}
                placeholder="Estimated Value ₹ (optional)"
                className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
              >
                Save Contribution
              </button>
            </form>
          </div>
        );
      })()}

      {mode === 'traceability' && activeItem && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-emerald-200 bg-white p-6 space-y-6 shadow-sm">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900">
                {activeItem.itemName}
              </h3>
              <p className="text-[15px] text-slate-600 mt-1.5">
                Quantity differences are tracked transparently without blaming members for transit damage or moisture rejection.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              {[
                {
                  label: 'Required',
                  val: activeItem.requiredQty,
                  tone: 'border-blue-200 bg-gradient-to-br from-blue-50 to-slate-100 text-blue-950',
                },
                {
                  label: 'Produced',
                  val: activeItem.producedQty,
                  tone: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-950',
                },
                {
                  label: 'Accepted',
                  val: activeItem.acceptedQty,
                  tone: 'border-green-300 bg-gradient-to-br from-green-50 to-emerald-100 text-green-950',
                },
                {
                  label: 'Rejected',
                  val: activeItem.rejectedQty,
                  tone: 'border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 text-orange-950',
                },
                {
                  label: 'Delivered',
                  val: activeItem.deliveredQty,
                  tone: 'border-cyan-200 bg-gradient-to-br from-cyan-50 to-sky-50 text-cyan-950',
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className={`rounded-xl border p-4 text-center shadow-sm ${stat.tone}`}
                >
                  <div className="font-mono tabular-nums text-2xl font-bold">{stat.val}</div>
                  <div className="text-sm font-semibold mt-1">{stat.label}</div>
                </div>
              ))}
            </div>

            {/* Compact Multi-Segment Traceability Bar with Semantic Legend */}
            {(() => {
              const req = Math.max(1, activeItem.requiredQty);
              const acceptedPct = Math.min(100, Math.round((activeItem.acceptedQty / req) * 100));
              const diffPct = Math.min(
                100 - acceptedPct,
                Math.round((activeItem.rejectedQty / req) * 100)
              );
              const unrecordedPct = Math.max(0, 100 - acceptedPct - diffPct);
              return (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                  <div className="flex justify-between text-sm font-bold text-slate-800">
                    <span>Batch Fulfillment Progress</span>
                    <span className="font-mono tabular-nums text-emerald-800">
                      {acceptedPct}% Accepted
                    </span>
                  </div>
                  <div className="h-4 w-full overflow-hidden rounded-full bg-slate-200 flex">
                    <div
                      className="h-full bg-gradient-to-r from-green-600 to-emerald-500"
                      style={{ width: `${acceptedPct}%` }}
                      title={`Accepted: ${activeItem.acceptedQty}`}
                    />
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-500"
                      style={{ width: `${diffPct}%` }}
                      title={`Quantity Difference / Rejected: ${activeItem.rejectedQty}`}
                    />
                    <div
                      className="h-full bg-slate-400"
                      style={{ width: `${unrecordedPct}%` }}
                      title="Not Yet Recorded"
                    />
                  </div>
                  <div className="flex flex-wrap gap-5 text-sm font-medium text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-green-600" />
                      Accepted ({activeItem.acceptedQty})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-orange-500" />
                      Quantity Difference ({activeItem.rejectedQty})
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full bg-slate-400" />
                      Not Yet Recorded ({Math.max(0, activeItem.requiredQty - activeItem.acceptedQty - activeItem.rejectedQty)})
                    </span>
                  </div>
                </div>
              );
            })()}

            {activeItem.notes && (
              <p className="rounded-xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50/70 p-4 text-sm font-medium text-orange-950">
                Traceability Note: {activeItem.notes}
              </p>
            )}
          </div>

          {(session.role === 'admin' || session.role === 'representative') && (
            <form
              onSubmit={handleSaveTraceability}
              className="lg:col-span-5 rounded-2xl border border-orange-200 bg-gradient-to-br from-white via-amber-50/35 to-emerald-50/40 p-6 space-y-4 h-fit shadow-sm"
            >
              <h3 className="font-display text-lg font-bold text-slate-900">
                Update Quality &amp; Delivery Counts
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  placeholder={`Produced (${activeItem.producedQty})`}
                  value={producedQty}
                  onChange={(e) => setProducedQty(e.target.value)}
                  className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
                <input
                  type="number"
                  min="0"
                  placeholder={`Accepted (${activeItem.acceptedQty})`}
                  value={acceptedQty}
                  onChange={(e) => setAcceptedQty(e.target.value)}
                  className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
                <input
                  type="number"
                  min="0"
                  placeholder={`Rejected (${activeItem.rejectedQty})`}
                  value={rejectedQty}
                  onChange={(e) => setRejectedQty(e.target.value)}
                  className="rounded-xl border border-orange-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
                <input
                  type="number"
                  min="0"
                  placeholder={`Delivered (${activeItem.deliveredQty})`}
                  value={deliveredQty}
                  onChange={(e) => setDeliveredQty(e.target.value)}
                  className="rounded-xl border border-cyan-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
              </div>
              <textarea
                rows={3}
                value={traceNote}
                onChange={(e) => setTraceNote(e.target.value)}
                placeholder="Neutral explanation for any quantity variance..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-emerald-700 via-teal-700 to-orange-600 py-3 min-h-[44px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity"
              >
                Record Traceability Update
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
