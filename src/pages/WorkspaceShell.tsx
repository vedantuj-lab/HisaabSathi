import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  History,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Mic,
  Package,
  Receipt,
  RefreshCw,
  Scale,
  ShieldCheck,
  SwitchCamera,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { ChartsPanel } from '../components/ChartsPanel.tsx';
import { APP_PHOTOS, PhotoBanner } from '../components/PhotoBanner.tsx';
import { VoiceAssistantDrawer } from '../components/VoiceAssistantDrawer.tsx';
import { AdminGovernanceModule } from '../components/modules/AdminGovernanceModule.tsx';
import { DiscrepancyCorrectionModule } from '../components/modules/DiscrepancyCorrectionModule.tsx';
import { ExpensesEvidenceModule } from '../components/modules/ExpensesEvidenceModule.tsx';
import { OrdersAndTraceabilityModule } from '../components/modules/OrdersAndTraceabilityModule.tsx';
import { SettlementPassportModule } from '../components/modules/SettlementPassportModule.tsx';
import { calculateDeterministicSettlement } from '../reconciliation/engine.ts';
import { apiClient } from '../services/apiClient.ts';
import {
  AuthSession,
  HisaabWorkspaceState,
  UserRole,
} from '../types/hisaab.ts';

interface WorkspaceShellProps {
  session: AuthSession;
  onLogout: () => void;
  onSwitchRole: () => void;
}

type NavTabId =
  | 'overview'
  | 'governance'
  | 'orders'
  | 'contributions'
  | 'confirmations'
  | 'traceability'
  | 'expenses'
  | 'evidence'
  | 'discrepancies'
  | 'corrections'
  | 'simulator'
  | 'settlements'
  | 'passport'
  | 'voice';

interface NavItem {
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface RoleTheme {
  label: string;
  pageBg: string;
  topAccentBar: string;
  sidebarBg: string;
  activeNav: string;
  headerAccent: string;
  bannerPhoto: string;
  bannerGradient: string;
  bannerAlt: string;
  bannerTitle: string;
  bannerSubtitle: string;
}

const ROLE_THEMES: Record<UserRole, RoleTheme> = {
  admin: {
    label: 'Administrator',
    pageBg: 'bg-gradient-to-br from-[#F0F5FF] via-[#F6F5FF] to-[#ECFEFF]',
    topAccentBar: 'bg-gradient-to-r from-slate-900 via-blue-700 via-violet-600 to-cyan-500',
    sidebarBg: 'bg-gradient-to-b from-[#07112B] via-[#172554] to-[#4C1D95] text-slate-100',
    activeNav: 'bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white shadow-md',
    headerAccent: 'text-blue-900 bg-gradient-to-r from-blue-50 to-cyan-50 border-blue-200',
    bannerPhoto: APP_PHOTOS.adminOffice,
    bannerGradient:
      'bg-gradient-to-r from-[#07112B]/95 via-blue-950/82 via-violet-900/72 to-cyan-900/60',
    bannerAlt:
      'Producer group operations administrator reviewing system governance records',
    bannerTitle: 'Platform Governance & Audit Oversight',
    bannerSubtitle:
      'Manage producer groups, role permissions, system configuration, and immutable audit trails.',
  },
  treasurer: {
    label: 'Treasurer',
    pageBg: 'bg-gradient-to-br from-[#ECFDF5] via-[#F7FEE7]/60 to-[#FFFBEB]',
    topAccentBar: 'bg-gradient-to-r from-emerald-800 via-emerald-600 via-teal-500 to-amber-500',
    sidebarBg: 'bg-gradient-to-b from-[#022C22] via-[#064E3B] to-[#0F766E] text-emerald-50',
    activeNav: 'bg-gradient-to-r from-emerald-500 via-teal-600 to-amber-500 text-white shadow-md',
    headerAccent: 'text-emerald-900 bg-gradient-to-r from-emerald-50 to-amber-50 border-emerald-200',
    bannerPhoto: APP_PHOTOS.treasurerLedger,
    bannerGradient:
      'bg-gradient-to-r from-emerald-950/95 via-teal-900/82 to-amber-800/65',
    bannerAlt: 'Women SHG treasurer verifying paper receipts alongside digital ledger',
    bannerTitle: 'Evidence Verification & Settlement Ledger',
    bannerSubtitle:
      'Inspect receipts and OCR matches, resolve discrepancies, run deterministic allocation simulations, and record payouts.',
  },
  representative: {
    label: 'Group Representative',
    pageBg: 'bg-gradient-to-br from-[#FAF5FF] via-[#FFF1F2]/75 to-[#FFF7ED]',
    topAccentBar: 'bg-gradient-to-r from-purple-800 via-rose-600 via-orange-500 to-amber-500',
    sidebarBg: 'bg-gradient-to-b from-[#2E1065] via-[#701A75] to-[#9F1239] text-purple-50',
    activeNav: 'bg-gradient-to-r from-purple-600 via-rose-600 to-orange-500 text-white shadow-md',
    headerAccent: 'text-purple-900 bg-gradient-to-r from-purple-50 to-rose-50 border-purple-200',
    bannerPhoto: APP_PHOTOS.repGroup,
    bannerGradient:
      'bg-gradient-to-r from-purple-950/95 via-rose-900/80 to-orange-800/65',
    bannerAlt: 'Women cooperative representative coordinating collective batch orders',
    bannerTitle: 'Collective Order & Member Operations',
    bannerSubtitle:
      'Coordinate orders, capture multilingual voice contributions, track production vs delivery counts, and approve settlement rules.',
  },
  member: {
    label: 'Producer Member',
    pageBg: 'bg-gradient-to-br from-[#F0FDFA] via-[#EFF6FF] to-[#FFF1F2]/60',
    topAccentBar: 'bg-gradient-to-r from-teal-700 via-sky-600 via-indigo-500 to-rose-500',
    sidebarBg: 'bg-gradient-to-b from-[#042F2E] via-[#075985] to-[#1E3A8A] text-teal-50',
    activeNav: 'bg-gradient-to-r from-teal-500 via-sky-600 to-indigo-600 text-white shadow-md',
    headerAccent: 'text-teal-900 bg-gradient-to-r from-teal-50 to-sky-50 border-teal-200',
    bannerPhoto: APP_PHOTOS.memberCraft,
    bannerGradient:
      'bg-gradient-to-r from-teal-950/95 via-sky-900/80 to-rose-800/65',
    bannerAlt: 'SHG artisan preparing packaged goods for collective dispatch',
    bannerTitle: 'My Contributions, Receipts & Payouts',
    bannerSubtitle:
      'Confirm your recorded quantities, upload expense receipts, check your settlement share by voice, and download your statement.',
  },
};

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  admin: [
    { id: 'overview', label: 'Admin Overview', icon: LayoutDashboard },
    { id: 'governance', label: 'Groups, Users & Settings', icon: Building2 },
    { id: 'orders', label: 'Order Oversight', icon: Package },
    { id: 'discrepancies', label: 'Discrepancy Monitoring', icon: AlertTriangle },
    { id: 'corrections', label: 'Correction & Audit History', icon: History },
    { id: 'passport', label: 'Order Passport Oversight', icon: Download },
    { id: 'voice', label: 'Voice Assistant', icon: Mic },
  ],
  treasurer: [
    { id: 'overview', label: 'Financial Overview', icon: Landmark },
    { id: 'expenses', label: 'Expenses & Evidence', icon: Receipt },
    { id: 'discrepancies', label: 'Discrepancy Centre', icon: AlertTriangle },
    { id: 'corrections', label: 'Correction History', icon: History },
    { id: 'simulator', label: 'Settlement Simulator', icon: Scale },
    { id: 'settlements', label: 'Settlements & Payments', icon: CheckCircle2 },
    { id: 'passport', label: 'Order Passport', icon: Download },
    { id: 'voice', label: 'Voice Assistant', icon: Mic },
  ],
  representative: [
    { id: 'overview', label: 'Group Overview', icon: Users },
    { id: 'orders', label: 'Orders', icon: Package },
    { id: 'contributions', label: 'Contributions & Confirmations', icon: ClipboardCheck },
    { id: 'traceability', label: 'Production Traceability', icon: Truck },
    { id: 'discrepancies', label: 'Discrepancy Review', icon: AlertTriangle },
    { id: 'corrections', label: 'Corrections', icon: History },
    { id: 'simulator', label: 'Settlement Approval', icon: Scale },
    { id: 'passport', label: 'Order Passport', icon: Download },
    { id: 'voice', label: 'Voice Assistant', icon: Mic },
  ],
  member: [
    { id: 'overview', label: 'My Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'My Orders', icon: Package },
    { id: 'contributions', label: 'My Contributions', icon: ClipboardCheck },
    { id: 'confirmations', label: 'My Confirmations', icon: CheckCircle2 },
    { id: 'expenses', label: 'My Receipts', icon: Receipt },
    { id: 'discrepancies', label: 'My Discrepancies', icon: AlertTriangle },
    { id: 'settlements', label: 'My Settlement', icon: Scale },
    { id: 'passport', label: 'My Order Statements', icon: Download },
    { id: 'voice', label: 'Voice Assistant', icon: Mic },
  ],
};

interface KpiCardItem {
  label: string;
  val: string;
  sub: string;
  cardCls: string;
  valueCls: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBoxCls: string;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  session,
  onLogout,
  onSwitchRole,
}) => {
  const [workspace, setWorkspace] = useState<HisaabWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [rbacProbeStatus, setRbacProbeStatus] = useState<string | null>(null);

  const theme = ROLE_THEMES[session.role];
  const navItems = ROLE_NAV_ITEMS[session.role];
  const hasVoiceTab = navItems.some((item) => item.id === 'voice');

  const loadWorkspace = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await apiClient.getWorkspace();
      setWorkspace(data);
    } catch (err: any) {
      setLoadError(err.message || 'Unable to load workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setActiveTab('overview');
    setLoading(true);
    loadWorkspace();
  }, [session.token, loadWorkspace]);

  const hs024Calc = useMemo(() => {
    if (!workspace) return null;
    const hs024 =
      workspace.orders.find((o) => o.orderCode === 'HS-024') ||
      workspace.orders[0];
    if (!hs024) return null;
    if (workspace.orderSummaries?.[hs024.id]) {
      return workspace.orderSummaries[hs024.id];
    }
    try {
      return calculateDeterministicSettlement({
        order: hs024,
        members: workspace.members,
        contributions: workspace.contributions,
        expenses: workspace.expenses,
        discrepancies: workspace.discrepancies,
        payments: workspace.payments,
        allocationMethod: hs024.approvedAllocationRule || 'quantity_based',
      });
    } catch {
      return null;
    }
  }, [workspace]);

  const handleMemberRbacProbe = async () => {
    const otherMemberId =
      session.memberId === 'mem_neha' ? 'mem_priya' : 'mem_neha';
    try {
      await apiClient.testRestrictedMemberAccess(otherMemberId);
      setRbacProbeStatus('Unexpected access granted.');
    } catch (err: any) {
      setRbacProbeStatus(`403 Forbidden enforced by backend: ${err.message}`);
    }
  };

  const handleOpenVoice = () => {
    if (hasVoiceTab) {
      setActiveTab('voice');
      setVoiceOpen(false);
    } else {
      setVoiceOpen(true);
    }
  };

  const renderKpiGrid = (kpis: KpiCardItem[]) => (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
      {kpis.map((k) => {
        const Icon = k.icon;
        return (
          <div
            key={k.label}
            className={`min-h-[136px] rounded-2xl border p-5 flex flex-col justify-between shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${k.cardCls}`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-bold text-slate-700 leading-snug">
                {k.label}
              </p>
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl shadow-xs shrink-0 ${k.iconBoxCls}`}
              >
                <Icon className="h-4 w-4 text-white" />
              </span>
            </div>
            <div className="mt-3">
              <p
                className={`font-mono tabular-nums text-[28px] lg:text-[30px] font-bold leading-tight tracking-tight ${k.valueCls}`}
              >
                {k.val}
              </p>
              <p className="mt-1 text-[13px] font-medium text-slate-600">{k.sub}</p>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderRoleKpis = () => {
    if (!workspace) return null;

    const openDiscrepancies = workspace.discrepancies.filter(
      (d) => d.status === 'open' || d.status === 'clarification_submitted'
    );
    const totalRevenue = workspace.orders.reduce((s, o) => s + o.revenueReceived, 0);
    const verifiedExpensesTotal = workspace.expenses
      .filter((e) => e.verificationStatus === 'verified')
      .reduce((s, e) => s + e.amount, 0);
    const awaitingExpenses = workspace.expenses.filter(
      (e) => e.verificationStatus === 'unverified'
    );
    const awaitingExpensesTotal = awaitingExpenses.reduce((s, e) => s + e.amount, 0);
    const disputedExpenses = workspace.expenses.filter(
      (e) =>
        e.verificationStatus === 'disputed' ||
        e.verificationStatus === 'duplicate_flagged'
    );
    const disputedExpensesTotal = disputedExpenses.reduce((s, e) => s + e.amount, 0);

    const activeOrdersCount = workspace.orders.filter(
      (o) => o.reconciliationStatus !== 'closed'
    ).length;
    const awaitingReconCount = workspace.orders.filter(
      (o) =>
        o.reconciliationStatus === 'open' || o.reconciliationStatus === 'in_review'
    ).length;
    const completedOrdersCount = workspace.orders.filter(
      (o) =>
        o.reconciliationStatus === 'closed' || o.reconciliationStatus === 'reconciled'
    ).length;

    if (session.role === 'admin') {
      return renderKpiGrid([
        {
          label: 'Total Groups',
          val: String(workspace.groups.length),
          sub: 'Active cooperatives',
          cardCls: 'border-blue-200 bg-gradient-to-br from-blue-50 via-white to-indigo-50',
          valueCls: 'text-blue-950',
          icon: Building2,
          iconBoxCls: 'bg-gradient-to-br from-blue-700 to-indigo-700',
        },
        {
          label: 'Total Members',
          val: String(workspace.members.length),
          sub: 'Role-scoped accounts',
          cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 via-white to-fuchsia-50',
          valueCls: 'text-purple-950',
          icon: Users,
          iconBoxCls: 'bg-gradient-to-br from-purple-700 to-fuchsia-600',
        },
        {
          label: 'Active Orders',
          val: String(activeOrdersCount),
          sub: 'Currently in progress',
          cardCls: 'border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-sky-50',
          valueCls: 'text-cyan-950',
          icon: Package,
          iconBoxCls: 'bg-gradient-to-br from-cyan-600 to-blue-600',
        },
        {
          label: 'Awaiting Reconciliation',
          val: String(awaitingReconCount),
          sub: 'Pending verification',
          cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50',
          valueCls: 'text-amber-950',
          icon: Clock,
          iconBoxCls: 'bg-gradient-to-br from-amber-500 to-orange-600',
        },
        {
          label: 'Open Discrepancies',
          val: String(openDiscrepancies.length),
          sub: 'Requiring follow-up',
          cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-pink-50',
          valueCls: 'text-rose-900',
          icon: AlertTriangle,
          iconBoxCls: 'bg-gradient-to-br from-rose-600 to-red-600',
        },
        {
          label: 'Completed Orders',
          val: String(completedOrdersCount),
          sub: 'Reconciled or closed',
          cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50',
          valueCls: 'text-emerald-950',
          icon: CheckCircle2,
          iconBoxCls: 'bg-gradient-to-br from-emerald-600 to-teal-600',
        },
      ]);
    }

    if (session.role === 'treasurer') {
      const pendingMemberPayments = workspace.settlements.reduce(
        (s, row) => s + Math.max(0, row.outstanding),
        0
      );
      return renderKpiGrid([
        {
          label: 'Revenue Received',
          val: `₹${totalRevenue.toLocaleString('en-IN')}`,
          sub: `Across ${workspace.orders.length} orders`,
          cardCls: 'border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-blue-50',
          valueCls: 'text-cyan-950',
          icon: Banknote,
          iconBoxCls: 'bg-gradient-to-br from-cyan-600 to-blue-700',
        },
        {
          label: 'Verified Expenses',
          val: `₹${verifiedExpensesTotal.toLocaleString('en-IN')}`,
          sub: 'Receipt confirmed',
          cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-green-50',
          valueCls: 'text-emerald-950',
          icon: CheckCircle2,
          iconBoxCls: 'bg-gradient-to-br from-emerald-600 to-green-600',
        },
        {
          label: 'Expenses Awaiting Review',
          val: `₹${awaitingExpensesTotal.toLocaleString('en-IN')}`,
          sub: `${awaitingExpenses.length} item(s) excluded`,
          cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 via-white to-yellow-50',
          valueCls: 'text-amber-950',
          icon: Clock,
          iconBoxCls: 'bg-gradient-to-br from-amber-500 to-orange-500',
        },
        {
          label: 'Disputed Transactions',
          val: String(disputedExpenses.length),
          sub: `₹${disputedExpensesTotal.toLocaleString('en-IN')} flagged`,
          cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-red-50',
          valueCls: 'text-rose-900',
          icon: AlertTriangle,
          iconBoxCls: 'bg-gradient-to-br from-rose-600 to-red-600',
        },
        {
          label: 'Distributable Surplus',
          val: `₹${(hs024Calc?.distributableAmount ?? 12000).toLocaleString('en-IN')}`,
          sub: 'HS-024 verified net',
          cardCls: 'border-teal-200 bg-gradient-to-br from-teal-50 via-white to-emerald-50',
          valueCls: 'text-teal-950',
          icon: Scale,
          iconBoxCls: 'bg-gradient-to-br from-teal-600 to-emerald-700',
        },
        {
          label: 'Pending Member Payments',
          val: `₹${pendingMemberPayments.toLocaleString('en-IN')}`,
          sub: 'Outstanding payouts',
          cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 via-white to-indigo-50',
          valueCls: 'text-purple-950',
          icon: Wallet,
          iconBoxCls: 'bg-gradient-to-br from-purple-700 to-indigo-700',
        },
      ]);
    }

    if (session.role === 'representative') {
      const pendingContribs = workspace.contributions.filter(
        (c) => c.confirmationStatus === 'pending'
      ).length;
      const confirmedContribs = workspace.contributions.filter(
        (c) => c.confirmationStatus === 'confirmed'
      ).length;
      const prodDiffs = workspace.orderItems.reduce(
        (s, item) => s + Math.max(0, item.requiredQty - item.acceptedQty),
        0
      );
      const readyClosure = workspace.orders.filter(
        (o) =>
          o.reconciliationStatus === 'reconciled' ||
          (o.reconciliationStatus === 'in_review' &&
            workspace.discrepancies.filter(
              (d) =>
                d.orderId === o.id &&
                (d.status === 'open' || d.status === 'clarification_submitted')
            ).length === 0)
      ).length;

      return renderKpiGrid([
        {
          label: 'Active Orders',
          val: String(activeOrdersCount),
          sub: 'Shared group batches',
          cardCls: 'border-blue-200 bg-gradient-to-br from-blue-50 via-white to-sky-50',
          valueCls: 'text-blue-950',
          icon: Package,
          iconBoxCls: 'bg-gradient-to-br from-blue-700 to-sky-600',
        },
        {
          label: 'Awaiting Confirmation',
          val: String(pendingContribs),
          sub: 'Member review pending',
          cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 via-white to-yellow-50',
          valueCls: 'text-amber-950',
          icon: Clock,
          iconBoxCls: 'bg-gradient-to-br from-amber-500 to-orange-500',
        },
        {
          label: 'Confirmed Contributions',
          val: String(confirmedContribs),
          sub: 'Verified by members',
          cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-teal-50',
          valueCls: 'text-emerald-950',
          icon: CheckCircle2,
          iconBoxCls: 'bg-gradient-to-br from-emerald-600 to-teal-600',
        },
        {
          label: 'Production Differences',
          val: String(prodDiffs),
          sub: 'Units short vs required',
          cardCls: 'border-orange-200 bg-gradient-to-br from-orange-50 via-white to-amber-50',
          valueCls: 'text-orange-950',
          icon: Truck,
          iconBoxCls: 'bg-gradient-to-br from-orange-600 to-amber-500',
        },
        {
          label: 'Discrepancies Awaiting Review',
          val: String(openDiscrepancies.length),
          sub: 'Open group issues',
          cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-red-50',
          valueCls: 'text-rose-900',
          icon: AlertTriangle,
          iconBoxCls: 'bg-gradient-to-br from-rose-600 to-red-600',
        },
        {
          label: 'Orders Ready for Closure',
          val: String(readyClosure),
          sub: 'Ready for sign-off',
          cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 via-white to-pink-50',
          valueCls: 'text-purple-950',
          icon: Scale,
          iconBoxCls: 'bg-gradient-to-br from-purple-700 to-rose-600',
        },
      ]);
    }

    // Member (6 Personal KPIs — strict personal isolation)
    const myPendingConfirmations = workspace.contributions.filter(
      (c) => c.confirmationStatus === 'pending'
    ).length;
    const mySettlements = workspace.settlements.filter(
      (s) => s.memberId === session.memberId
    );
    const myPendingTotal = mySettlements.reduce(
      (sum, s) => sum + Math.max(0, s.outstanding),
      0
    );
    const myPaidTotal = mySettlements.reduce((sum, s) => sum + s.alreadyPaid, 0);

    return renderKpiGrid([
      {
        label: 'My Active Orders',
        val: String(workspace.orders.length),
        sub: `Linked to ${session.displayName}`,
        cardCls: 'border-teal-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50',
        valueCls: 'text-teal-950',
        icon: Package,
        iconBoxCls: 'bg-gradient-to-br from-teal-600 to-cyan-600',
      },
      {
        label: 'My Contributions',
        val: String(workspace.contributions.length),
        sub: 'Recorded entries',
        cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-lime-50',
        valueCls: 'text-emerald-950',
        icon: ClipboardCheck,
        iconBoxCls: 'bg-gradient-to-br from-emerald-600 to-green-600',
      },
      {
        label: 'My Pending Confirmations',
        val: String(myPendingConfirmations),
        sub: 'Awaiting your sign-off',
        cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50',
        valueCls: 'text-amber-950',
        icon: Clock,
        iconBoxCls: 'bg-gradient-to-br from-amber-500 to-orange-500',
      },
      {
        label: 'My Submitted Receipts',
        val: String(workspace.evidence.length),
        sub: `Out of ${workspace.expenses.length} expenses`,
        cardCls: 'border-sky-200 bg-gradient-to-br from-sky-50 via-white to-blue-50',
        valueCls: 'text-sky-950',
        icon: Receipt,
        iconBoxCls: 'bg-gradient-to-br from-sky-600 to-blue-600',
      },
      {
        label: 'My Open Disputes',
        val: String(openDiscrepancies.length),
        sub: 'Private to your records',
        cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 via-white to-pink-50',
        valueCls: 'text-rose-900',
        icon: AlertTriangle,
        iconBoxCls: 'bg-gradient-to-br from-rose-600 to-pink-600',
      },
      {
        label: 'My Settlement Status',
        val: `₹${myPendingTotal.toLocaleString('en-IN')}`,
        sub: `Paid: ₹${myPaidTotal.toLocaleString('en-IN')}`,
        cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 via-white to-indigo-50',
        valueCls: 'text-purple-950',
        icon: Wallet,
        iconBoxCls: 'bg-gradient-to-br from-purple-700 to-indigo-600',
      },
    ]);
  };

  const renderOverview = () => {
    if (!workspace) return null;

    return (
      <div className="space-y-7 animate-fade-slide">
        <PhotoBanner
          src={theme.bannerPhoto}
          alt={theme.bannerAlt}
          gradientOverlayClass={theme.bannerGradient}
          minHeightClass="min-h-[196px]"
        >
          <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 text-white">
            <div className="max-w-3xl">
              <p className="text-sm font-bold uppercase tracking-wider text-cyan-200 mb-2">
                {workspace.groups[0]?.name || 'Sakhi Udyog Producer Group (Demo)'} ·{' '}
                {theme.label}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl lg:text-[32px] font-bold tracking-tight leading-tight">
                {theme.bannerTitle}
              </h2>
              <p className="text-[15px] sm:text-base text-white/95 mt-2 leading-relaxed">
                {theme.bannerSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenVoice}
                className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-amber-300 to-cyan-300 px-5 py-3 min-h-[44px] text-sm font-bold text-slate-950 hover:brightness-105 whitespace-nowrap shrink-0 shadow-md"
              >
                <Mic className="h-5 w-5 text-purple-900" />
                Open Voice Assistant
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTab(
                    session.role === 'treasurer'
                      ? 'expenses'
                      : session.role === 'representative'
                      ? 'contributions'
                      : session.role === 'member'
                      ? 'settlements'
                      : 'governance'
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl border border-white/40 bg-white/15 px-5 py-3 min-h-[44px] text-sm font-bold text-white hover:bg-white/25 whitespace-nowrap shrink-0"
              >
                Quick Action
              </button>
            </div>
          </div>
        </PhotoBanner>

        {/* Role-Specific 6 KPI Cards */}
        {renderRoleKpis()}

        {/* Member-specific Notifications + RBAC Privacy Verification */}
        {session.role === 'member' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-white to-teal-50/70 p-6 shadow-sm">
              <div className="flex items-center gap-2.5 mb-4">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-cyan-600 text-white">
                  <Bell className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  My Recent Notifications
                </h3>
              </div>
              {workspace.notifications.length === 0 ? (
                <p className="text-[15px] text-slate-600">No alerts right now.</p>
              ) : (
                <ul className="space-y-3">
                  {workspace.notifications.slice(0, 4).map((n) => (
                    <li
                      key={n.id}
                      className="rounded-xl border border-teal-200/70 bg-white p-4 text-[15px] shadow-xs"
                    >
                      <p className="font-bold text-teal-950">{n.title}</p>
                      <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50/80 via-white to-indigo-50/70 p-6 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center gap-2.5 mb-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-indigo-700 text-white">
                    <Lock className="h-5 w-5" />
                  </span>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Privacy &amp; Role Isolation Verification
                  </h3>
                </div>
                <p className="text-[15px] leading-relaxed text-slate-700">
                  Members can view and confirm only their own records and settlements. Test backend enforcement by attempting to request another member&apos;s private endpoint:
                </p>
              </div>
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  onClick={handleMemberRbacProbe}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-700 to-indigo-700 px-5 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105 whitespace-nowrap shadow-sm"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verify Cross-Member Access Block
                </button>
                {rbacProbeStatus && (
                  <p className="rounded-xl border border-sky-200 bg-white px-4 py-3 text-sm font-semibold text-sky-950">
                    {rbacProbeStatus}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Role-Filtered Analytics Charts (Hidden for Member) */}
        <ChartsPanel workspace={workspace} role={session.role} />

        {/* Role-Specific Recent Activity */}
        {session.role === 'admin' && (
          <div className="rounded-2xl border border-indigo-200 bg-white overflow-hidden shadow-sm">
            <div className="flex items-center gap-3 border-b border-indigo-100 bg-gradient-to-r from-blue-50 via-indigo-50 to-violet-50 px-6 py-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 text-white">
                <Activity className="h-5 w-5" />
              </span>
              <h3 className="font-display text-xl font-bold text-slate-900">
                Recent System Activity
              </h3>
            </div>
            <div className="divide-y divide-indigo-50 text-[15px] px-6">
              {workspace.auditLogs.slice(0, 5).map((log, idx) => (
                <div
                  key={log.id}
                  className={`py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                    idx % 2 === 1 ? 'bg-slate-50/40 -mx-6 px-6' : ''
                  }`}
                >
                  <div>
                    <span className="font-bold text-slate-900">{log.actorName}</span>{' '}
                    <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 text-blue-900 font-mono text-xs font-bold">
                      {log.action}
                    </span>{' '}
                    <span className="text-slate-700">{log.summary}</span>
                  </div>
                  <span className="font-mono text-sm font-medium text-indigo-700 shrink-0">
                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {session.role === 'treasurer' && (
          <div className="rounded-2xl border border-emerald-200 bg-white overflow-hidden shadow-sm">
            <div className="flex items-center gap-3 border-b border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 px-6 py-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
                <Activity className="h-5 w-5" />
              </span>
              <h3 className="font-display text-xl font-bold text-slate-900">
                Recent Financial Activity
              </h3>
            </div>
            <div className="p-6 grid grid-cols-1 gap-6 md:grid-cols-2 text-[15px]">
              <div className="space-y-3">
                <p className="font-bold text-emerald-950">Latest Member Disbursements</p>
                {workspace.payments.length === 0 ? (
                  <p className="text-slate-500">No disbursements recorded yet.</p>
                ) : (
                  workspace.payments.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50/70 to-teal-50/50 px-4 py-3"
                    >
                      <span className="font-semibold text-slate-900">
                        {p.memberName} ({p.method.toUpperCase()})
                      </span>
                      <span className="font-mono tabular-nums font-bold text-emerald-800">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-3">
                <p className="font-bold text-amber-950">Latest Expense Corrections</p>
                {workspace.corrections.length === 0 ? (
                  <p className="text-slate-500">No corrections logged yet.</p>
                ) : (
                  workspace.corrections.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50/70 to-orange-50/40 px-4 py-3"
                    >
                      <div className="font-semibold text-slate-900">
                        {c.oldValue} → {c.newValue}
                      </div>
                      <div className="text-sm text-slate-700 truncate mt-0.5">
                        {c.reason}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {session.role === 'representative' && (
          <div className="rounded-2xl border border-purple-200 bg-white overflow-hidden shadow-sm">
            <div className="flex items-center gap-3 border-b border-purple-100 bg-gradient-to-r from-purple-50 via-rose-50 to-orange-50 px-6 py-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-purple-700 to-rose-600 text-white">
                <Package className="h-5 w-5" />
              </span>
              <h3 className="font-display text-xl font-bold text-slate-900">
                Order Progress Summary
              </h3>
            </div>
            <div className="divide-y divide-purple-50 text-[15px] px-6">
              {workspace.orders.map((o) => {
                const item = workspace.orderItems.find((i) => i.orderId === o.id);
                const accepted = item?.acceptedQty ?? 0;
                const req = Math.max(1, o.requiredQuantity);
                const pct = Math.min(100, Math.round((accepted / req) * 100));
                return (
                  <div
                    key={o.id}
                    className="py-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-mono font-bold text-purple-800">
                          {o.orderCode}
                        </span>{' '}
                        <span className="font-bold text-slate-900">{o.productName}</span>
                      </div>
                      <div className="flex items-center gap-4 text-slate-700 font-mono tabular-nums">
                        <span>
                          Accepted: {accepted}/{o.requiredQuantity} {o.unit}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-1 font-sans text-xs font-bold capitalize ${
                            o.reconciliationStatus === 'closed' ||
                            o.reconciliationStatus === 'reconciled'
                              ? 'bg-emerald-100 text-emerald-800'
                              : o.reconciliationStatus === 'in_review'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {o.reconciliationStatus.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-purple-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-600 via-rose-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderActiveContent = () => {
    if (loading) {
      return (
        <div className="flex min-h-[380px] items-center justify-center rounded-2xl border border-indigo-100 bg-white/90 shadow-sm">
          <div className="text-center space-y-3">
            <RefreshCw className="mx-auto h-7 w-7 animate-spin text-indigo-600" />
            <p className="text-base font-semibold text-slate-700">
              Loading role workspace...
            </p>
          </div>
        </div>
      );
    }

    if (loadError || !workspace) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-600 mb-3" />
          <h3 className="font-display text-xl font-bold text-slate-900">
            Could not load workspace
          </h3>
          <p className="text-[15px] text-slate-600 mt-2 mb-5">{loadError}</p>
          <button
            type="button"
            onClick={loadWorkspace}
            className="rounded-xl bg-gradient-to-r from-indigo-700 to-purple-700 px-5 py-3 min-h-[44px] text-sm font-bold text-white"
          >
            Retry
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'overview':
        return renderOverview();
      case 'governance':
        return (
          <AdminGovernanceModule
            session={session}
            workspace={workspace}
            onRefresh={loadWorkspace}
          />
        );
      case 'orders':
      case 'contributions':
      case 'confirmations':
      case 'traceability':
        return (
          <OrdersAndTraceabilityModule
            session={session}
            workspace={workspace}
            mode={activeTab}
            onRefresh={loadWorkspace}
          />
        );
      case 'expenses':
      case 'evidence':
        return (
          <ExpensesEvidenceModule
            session={session}
            workspace={workspace}
            mode={activeTab}
            onRefresh={loadWorkspace}
          />
        );
      case 'discrepancies':
      case 'corrections':
        return (
          <DiscrepancyCorrectionModule
            session={session}
            workspace={workspace}
            mode={activeTab}
            onRefresh={loadWorkspace}
          />
        );
      case 'simulator':
      case 'settlements':
      case 'passport':
        return (
          <SettlementPassportModule
            session={session}
            workspace={workspace}
            mode={activeTab}
            onRefresh={loadWorkspace}
          />
        );
      case 'voice':
        return (
          <VoiceAssistantDrawer
            session={session}
            workspace={workspace}
            onRefresh={loadWorkspace}
            isOpen={true}
            onToggleOpen={setVoiceOpen}
            variant="page"
          />
        );
      default:
        return renderOverview();
    }
  };

  return (
    <div className={`min-h-screen flex ${theme.pageBg}`}>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-[264px] lg:flex-col lg:fixed lg:inset-y-0 ${theme.sidebarBg} px-5 py-6 shadow-xl`}
      >
        <div className="mb-6 flex items-center justify-between px-1">
          <BrandLogo variant="light" size="md" />
        </div>

        <div className="mb-6 rounded-2xl border border-white/15 bg-white/10 p-4 text-sm backdrop-blur-xs">
          <p className="font-bold text-white truncate">{session.displayName}</p>
          <p className="text-cyan-200 font-semibold mt-0.5">{theme.label}</p>
          <p className="text-xs text-white/75 mt-1.5">
            {session.authMode === 'firebase_google'
              ? 'Google Firebase Auth'
              : 'Prototype Session (Demo)'}
          </p>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-left text-[15px] font-semibold transition-all whitespace-nowrap ${
                  active
                    ? theme.activeNav
                    : 'text-white/85 hover:bg-white/12 hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          {!hasVoiceTab && (
            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-left text-[15px] font-semibold transition-colors whitespace-nowrap text-white/85 hover:bg-white/12 hover:text-white"
            >
              <Mic className="h-5 w-5 shrink-0" />
              <span className="truncate">Voice Assistant</span>
            </button>
          )}
        </nav>

        <div className="pt-4 mt-4 border-t border-white/15 space-y-2">
          <button
            type="button"
            onClick={onSwitchRole}
            className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-white/90 hover:bg-white/12 whitespace-nowrap"
          >
            <SwitchCamera className="h-5 w-5 shrink-0" />
            Switch Role
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-rose-200 hover:bg-rose-950/60 whitespace-nowrap"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/60 backdrop-blur-[2px]">
          <div className={`w-80 ${theme.sidebarBg} p-6 flex flex-col`}>
            <div className="flex items-center justify-between mb-6">
              <BrandLogo variant="light" size="md" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-white/85 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-left text-[15px] font-semibold whitespace-nowrap ${
                      active ? theme.activeNav : 'text-white/85 hover:bg-white/12'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              {!hasVoiceTab && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setVoiceOpen(true);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-left text-[15px] font-semibold whitespace-nowrap text-white/85 hover:bg-white/12"
                >
                  <Mic className="h-5 w-5 shrink-0" />
                  <span>Voice Assistant</span>
                </button>
              )}
            </nav>
            <div className="pt-4 border-t border-white/15 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSwitchRole();
                }}
                className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-white/90 hover:bg-white/12"
              >
                <SwitchCamera className="h-5 w-5" />
                Switch Role
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 min-h-[44px] text-sm font-semibold text-rose-200 hover:bg-rose-950/60"
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[264px] flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-xs">
          <div className={`h-1 w-full ${theme.topAccentBar}`} />
          <div className="px-5 sm:px-8 lg:px-10 py-3.5 min-h-[72px] flex w-full items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-xl border border-slate-200 p-2.5 text-slate-700"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-xl sm:text-2xl lg:text-[26px] font-bold text-slate-900 truncate leading-tight">
                  {navItems.find((n) => n.id === activeTab)?.label || 'Workspace'}
                </h1>
                <p className="text-sm text-slate-600 truncate mt-0.5">
                  Sakhi Udyog Producer Group (Demo) · Deterministic Reconciliation Active
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span
                className={`hidden sm:inline-flex items-center rounded-xl border px-3.5 py-2 text-sm font-bold whitespace-nowrap ${theme.headerAccent}`}
              >
                {theme.label}
              </span>
              <button
                type="button"
                onClick={loadWorkspace}
                title="Refresh workspace data"
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2 min-h-[42px] text-sm font-bold text-indigo-800 hover:bg-indigo-100 whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={onSwitchRole}
                className="inline-flex items-center gap-2 rounded-xl border border-purple-200 bg-purple-50/70 px-4 py-2 min-h-[42px] text-sm font-bold text-purple-800 hover:bg-purple-100 whitespace-nowrap"
              >
                <SwitchCamera className="h-4 w-4" />
                <span className="hidden md:inline">Switch Role</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-[1700px] w-full mx-auto px-5 py-6 sm:px-8 lg:px-10 lg:py-8 pb-24">
          {renderActiveContent()}
        </main>
      </div>

      {workspace && activeTab !== 'voice' && (
        <VoiceAssistantDrawer
          session={session}
          workspace={workspace}
          onRefresh={loadWorkspace}
          isOpen={voiceOpen}
          onToggleOpen={setVoiceOpen}
          variant="drawer"
        />
      )}
    </div>
  );
};
