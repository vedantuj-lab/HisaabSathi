import React, { useMemo, useState } from 'react';
import { CheckCircle2, Lock, Search, Settings, ShieldCheck, UserPlus } from 'lucide-react';
import { APP_PHOTOS, PhotoBanner } from '../PhotoBanner.tsx';
import { apiClient } from '../../services/apiClient.ts';
import {
  AuthSession,
  HisaabWorkspaceState,
  UserRole,
  VoiceLanguage,
} from '../../types/hisaab.ts';

interface Props {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  onRefresh: () => Promise<void>;
}

const ROLE_BADGE_STYLE: Record<UserRole, string> = {
  admin: 'bg-blue-100 text-blue-900 border-blue-200',
  treasurer: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  representative: 'bg-purple-100 text-purple-900 border-purple-200',
  member: 'bg-teal-100 text-teal-900 border-teal-200',
};

export const AdminGovernanceModule: React.FC<Props> = ({
  session,
  workspace,
  onRefresh,
}) => {
  const [groupName, setGroupName] = useState('');
  const [groupLocation, setGroupLocation] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<UserRole>('member');
  const [memberPhone, setMemberPhone] = useState('+91 98220 ');
  const [defaultLang, setDefaultLang] = useState<VoiceLanguage>(
    workspace.settings.defaultLanguage
  );
  const [receiptThreshold, setReceiptThreshold] = useState(
    String(workspace.settings.requireReceiptForAboveAmount)
  );
  const [rbacCheckResult, setRbacCheckResult] = useState<string | null>(null);
  const [govSection, setGovSection] = useState<'all' | 'groups' | 'permissions' | 'settings'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredMembers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return workspace.members.filter((m) => {
      const matchesRole = userRoleFilter === 'all' || m.role === userRoleFilter;
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [workspace.members, userSearch, userRoleFilter]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.createGroup({ name: groupName, location: groupLocation });
      setGroupName('');
      setGroupLocation('');
      setFeedback('Producer group registered.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.addMember({
        name: memberName,
        role: memberRole,
        phone: memberPhone,
        upiHandle: `${memberName.toLowerCase().replace(/\s+/g, '')}@okaxis`,
        preferredLanguage: 'hi-IN',
      });
      setMemberName('');
      setFeedback('Member added to producer group.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.updateSettings({
        defaultLanguage: defaultLang,
        requireReceiptForAboveAmount: Number(receiptThreshold),
      });
      setFeedback('Platform language and evidence settings updated.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const runRbacAccessTest = async () => {
    try {
      await apiClient.testRestrictedMemberAccess('mem_neha');
      setRbacCheckResult(
        `Authorized (${session.role}): Backend permitted access to member private record.`
      );
    } catch (err: any) {
      setRbacCheckResult(`Backend Enforced Rejection: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6 animate-fade-slide">
      <PhotoBanner
        src={APP_PHOTOS.adminGovernance}
        alt="Producer group administrators reviewing cooperative membership registers and bylaws"
        gradientOverlayClass="bg-gradient-to-r from-[#08122E]/95 via-blue-900/85 via-violet-900/75 to-cyan-800/65"
        minHeightClass="min-h-[172px]"
      >
        <div className="flex flex-col justify-between gap-5 p-6 sm:p-8 lg:flex-row lg:items-center text-white">
          <div>
            <p className="text-sm font-bold text-cyan-200">
              Producer Group Governance, Role Permissions &amp; Reconciliation Configuration
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1.5">
              Groups, Users, Permissions &amp; System Settings
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-white/15 p-1.5 text-sm backdrop-blur-xs">
            {(
              [
                { id: 'all', label: 'All Governance' },
                { id: 'groups', label: 'Groups & Users' },
                { id: 'permissions', label: 'Access & Permissions' },
                { id: 'settings', label: 'System Settings' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGovSection(tab.id)}
                className={`rounded-lg px-3.5 py-2 min-h-[40px] font-bold whitespace-nowrap transition-all ${
                  govSection === tab.id
                    ? 'bg-gradient-to-r from-cyan-300 to-amber-300 text-slate-950 shadow-sm'
                    : 'text-slate-100 hover:bg-white/15'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </PhotoBanner>

      {feedback && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Groups & Members Directory */}
        <div className="lg:col-span-7 space-y-6">
          {(govSection === 'all' || govSection === 'groups') && (
            <div className="rounded-2xl border border-blue-200 bg-white overflow-hidden shadow-sm">
              <div className="border-b border-blue-100 bg-gradient-to-r from-blue-50 via-indigo-50 to-cyan-50 px-6 py-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Groups &amp; User Management ({workspace.groups.length})
                </h3>
              </div>
              <div className="p-6 space-y-3">
                {workspace.groups.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200/80 bg-gradient-to-r from-blue-50/60 to-indigo-50/40 px-5 py-4 text-[15px]"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{g.name}</div>
                      <div className="text-sm text-slate-600 mt-0.5">
                        {g.location} · Reg: {g.registrationCode}
                      </div>
                    </div>
                    <span className="inline-flex items-center rounded-lg border border-cyan-300 bg-cyan-100 px-3 py-1 font-mono text-xs text-cyan-950 font-bold">
                      {g.isDemo ? 'DEMO' : 'ACTIVE'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(govSection === 'all' || govSection === 'groups' || govSection === 'permissions') && (
            <div className="rounded-2xl border border-violet-200 bg-white overflow-hidden shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-gradient-to-r from-violet-50 via-indigo-50 to-blue-50 px-6 py-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Group Access &amp; Role Permissions ({filteredMembers.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-indigo-500" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search member or phone..."
                      className="rounded-xl border border-indigo-200 bg-white pl-9 pr-3.5 py-2 min-h-[42px] text-sm focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <select
                    aria-label="Filter users by role"
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value as any)}
                    className="rounded-xl border border-indigo-200 bg-white px-3.5 py-2 min-h-[42px] text-sm font-semibold text-slate-800"
                  >
                    <option value="all">All Roles</option>
                    <option value="admin">Admin</option>
                    <option value="treasurer">Treasurer</option>
                    <option value="representative">Representative</option>
                    <option value="member">Member</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-[15px]">
                  <thead className="bg-gradient-to-r from-slate-900 via-blue-950 to-violet-950 text-white text-sm">
                    <tr>
                      <th className="px-4 py-3.5 font-semibold">Name</th>
                      <th className="px-4 py-3.5 font-semibold">Role</th>
                      <th className="px-4 py-3.5 font-semibold">Language</th>
                      <th className="px-4 py-3.5 font-semibold">Phone</th>
                      <th className="px-4 py-3.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-indigo-50">
                    {filteredMembers.map((m, idx) => (
                      <tr
                        key={m.id}
                        className={`hover:bg-blue-50/50 transition-colors ${
                          idx % 2 === 1 ? 'bg-indigo-50/25' : 'bg-white'
                        }`}
                      >
                        <td className="px-4 py-4 font-bold text-slate-900">{m.name}</td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-bold capitalize ${ROLE_BADGE_STYLE[m.role]}`}
                          >
                            {m.role}
                          </span>
                        </td>
                        <td className="px-4 py-4 font-mono text-sm text-slate-700">{m.preferredLanguage}</td>
                        <td className="px-4 py-4 font-mono text-sm text-slate-700">{m.phone}</td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-0.5 uppercase text-xs text-emerald-900 font-bold">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {m.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {filteredMembers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                          No users match the search or role filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* System Audit Logs */}
          <div className="rounded-2xl border border-cyan-200 bg-white overflow-hidden shadow-sm">
            <div className="border-b border-cyan-100 bg-gradient-to-r from-cyan-50 via-blue-50 to-indigo-50 px-6 py-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Recent Platform Audit Trail ({workspace.auditLogs.length})
              </h3>
            </div>
            <div className="p-6 space-y-3 max-h-80 overflow-y-auto">
              {workspace.auditLogs.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-[15px]"
                >
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <span className="font-bold text-blue-950">
                      {a.actorName} · {a.action}
                    </span>
                    <span className="font-mono text-indigo-700">{a.createdAt.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="text-slate-700 mt-1">{a.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Forms */}
        <div className="lg:col-span-5 space-y-6">
          {(govSection === 'all' || govSection === 'groups') && session.role === 'admin' && (
            <form
              onSubmit={handleCreateGroup}
              className="rounded-2xl border border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-cyan-50/50 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2.5 text-blue-950">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-cyan-600 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold">
                  Register Producer Group
                </h3>
              </div>
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group Name (e.g. Pragati Mahila Sangh)"
                className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <input
                type="text"
                required
                value={groupLocation}
                onChange={(e) => setGroupLocation(e.target.value)}
                placeholder="District / State"
                className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-blue-700 via-indigo-700 to-cyan-600 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105 shadow-sm"
              >
                Create Group
              </button>
            </form>
          )}

          {(govSection === 'all' || govSection === 'groups') &&
            (session.role === 'admin' || session.role === 'representative') && (
            <form
              onSubmit={handleAddMember}
              className="rounded-2xl border border-violet-200 bg-gradient-to-br from-white via-violet-50/45 to-purple-50/50 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2.5 text-violet-950">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-700 to-fuchsia-600 text-white">
                  <UserPlus className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold">Add Group Member</h3>
              </div>
              <input
                type="text"
                required
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
                placeholder="Member Name"
                className="w-full rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as UserRole)}
                  className="rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
                >
                  <option value="member">Member</option>
                  <option value="representative">Representative</option>
                  <option value="treasurer">Treasurer</option>
                </select>
                <input
                  type="text"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-violet-700 to-fuchsia-600 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-105 shadow-sm"
              >
                Add Member
              </button>
            </form>
          )}

          {(govSection === 'all' || govSection === 'settings') && session.role === 'admin' && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-white via-indigo-50/45 to-amber-50/40 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2.5 text-slate-900">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 via-indigo-700 to-amber-600 text-white">
                  <Settings className="h-5 w-5" />
                </span>
                <h3 className="font-display text-lg font-bold">
                  System Settings (Language &amp; Evidence)
                </h3>
              </div>
              <select
                value={defaultLang}
                onChange={(e) => setDefaultLang(e.target.value as VoiceLanguage)}
                className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px]"
              >
                <option value="hi-IN">Hindi (Default)</option>
                <option value="mr-IN">Marathi</option>
                <option value="hinglish">Hinglish</option>
                <option value="en-IN">English (India)</option>
              </select>
              <div>
                <label className="block text-sm font-bold text-indigo-950 mb-1.5">
                  Mandatory Receipt Threshold (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={receiptThreshold}
                  onChange={(e) => setReceiptThreshold(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 min-h-[44px] text-[15px] font-mono"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-gradient-to-r from-slate-900 via-blue-900 to-violet-800 py-3 min-h-[44px] text-sm font-bold text-white hover:brightness-110 shadow-sm"
              >
                Save Configuration
              </button>
            </form>
          )}

          {/* Live Backend RBAC Test */}
          <div className="rounded-2xl border border-cyan-300 bg-gradient-to-br from-cyan-50 via-white to-sky-50 p-6 space-y-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-cyan-950">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-blue-700 text-white">
                <Lock className="h-5 w-5" />
              </span>
              <h3 className="font-display text-base font-bold">
                Backend Permission Probe (Neha Private Record)
              </h3>
            </div>
            <p className="text-[15px] text-slate-700 leading-relaxed">
              Tests server-side RBAC enforcement on restricted member data.
            </p>
            <button
              type="button"
              onClick={runRbacAccessTest}
              className="rounded-xl bg-gradient-to-r from-cyan-700 to-blue-700 px-5 py-2.5 min-h-[44px] text-sm font-bold text-white hover:brightness-105 shadow-xs"
            >
              Test Access Control
            </button>
            {rbacCheckResult && (
              <p className="text-sm font-mono text-slate-900 bg-white rounded-xl p-3.5 border border-cyan-200">
                {rbacCheckResult}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
