import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  Lock,
  Shield,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { APP_PHOTOS, PhotoBanner } from '../components/PhotoBanner.tsx';
import { auth, googleAuthProvider, testConnection } from '../lib/firebase.ts';
import { apiClient } from '../services/apiClient.ts';
import { syncUserProfileToFirestore } from '../services/firebaseSync.ts';
import { AuthSession, UserRole } from '../types/hisaab.ts';

interface RoleLoginPageProps {
  initialRole?: UserRole;
  onBackLanding: () => void;
  onAuthenticated: (session: AuthSession, rememberMe?: boolean) => void;
}

interface RoleCardConfig {
  role: UserRole;
  title: string;
  purpose: string;
  description: string;
  signInTitle: string;
  signInDescription: string;
  photo: string;
  imageAlt: string;
  overlayGradient: string;
  cardSurface: string;
  selectedBorder: string;
  accentText: string;
  panelHeaderBg: string;
  inputFocusCls: string;
  buttonGradient: string;
  selectedButtonClass: string;
  sampleIdentifierPlaceholder: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_CARDS: RoleCardConfig[] = [
  {
    role: 'admin',
    title: 'Administrator',
    purpose: 'Governance, user management & platform oversight',
    description:
      'Manage producer groups, user permissions, system activity and reconciliation oversight.',
    signInTitle: 'Administrator Sign In',
    signInDescription: 'Access platform administration and governance tools.',
    photo: APP_PHOTOS.adminOffice,
    imageAlt: 'Woman managing producer group records at an administrative desk',
    overlayGradient:
      'bg-gradient-to-t from-[#08122E]/95 via-blue-900/65 to-violet-800/30',
    cardSurface: 'bg-gradient-to-b from-white to-blue-50/75',
    selectedBorder: 'border-blue-600 ring-4 ring-blue-500/20 shadow-xl scale-[1.01]',
    accentText: 'text-blue-700',
    panelHeaderBg: 'bg-gradient-to-r from-[#0F172A] via-blue-800 to-violet-700 text-white',
    inputFocusCls: 'border-blue-200 focus:border-blue-600 focus:ring-blue-500/20',
    buttonGradient: 'bg-gradient-to-r from-blue-800 via-indigo-700 to-cyan-600 hover:brightness-105',
    selectedButtonClass: 'bg-gradient-to-r from-slate-900 via-blue-800 to-violet-700 text-white',
    sampleIdentifierPlaceholder: 'admin@yourgroup.org',
    icon: Shield,
  },
  {
    role: 'treasurer',
    title: 'Treasurer',
    purpose: 'Financial verification & settlements',
    description:
      'Verify expenses, review receipts, resolve discrepancies and manage member settlements.',
    signInTitle: 'Treasurer Sign In',
    signInDescription: 'Access financial verification and settlement management.',
    photo: APP_PHOTOS.treasurerLedger,
    imageAlt: 'Woman reviewing financial ledgers, calculator and paper receipts',
    overlayGradient:
      'bg-gradient-to-t from-emerald-950/95 via-emerald-800/65 to-amber-700/30',
    cardSurface: 'bg-gradient-to-b from-white to-emerald-50/80',
    selectedBorder: 'border-emerald-600 ring-4 ring-emerald-500/20 shadow-xl scale-[1.01]',
    accentText: 'text-emerald-700',
    panelHeaderBg: 'bg-gradient-to-r from-emerald-900 via-emerald-700 to-amber-600 text-white',
    inputFocusCls: 'border-emerald-200 focus:border-emerald-600 focus:ring-emerald-500/20',
    buttonGradient: 'bg-gradient-to-r from-emerald-700 via-teal-600 to-amber-600 hover:brightness-105',
    selectedButtonClass: 'bg-gradient-to-r from-emerald-900 via-emerald-700 to-teal-700 text-white',
    sampleIdentifierPlaceholder: 'treasurer@yourgroup.org',
    icon: Landmark,
  },
  {
    role: 'representative',
    title: 'Group Representative',
    purpose: 'Collective orders & member coordination',
    description:
      'Manage collective orders, record contributions, confirm production and approve group closures.',
    signInTitle: 'Group Representative Sign In',
    signInDescription: 'Access group orders, contributions and approval workflows.',
    photo: APP_PHOTOS.repGroup,
    imageAlt: 'Women discussing collective production orders and reviewing documents together',
    overlayGradient:
      'bg-gradient-to-t from-purple-950/95 via-rose-800/65 to-orange-700/35',
    cardSurface: 'bg-gradient-to-b from-white to-rose-50/75',
    selectedBorder: 'border-purple-600 ring-4 ring-rose-500/20 shadow-xl scale-[1.01]',
    accentText: 'text-purple-700',
    panelHeaderBg: 'bg-gradient-to-r from-purple-900 via-rose-700 to-orange-600 text-white',
    inputFocusCls: 'border-purple-200 focus:border-purple-600 focus:ring-purple-500/20',
    buttonGradient: 'bg-gradient-to-r from-purple-700 via-rose-600 to-orange-500 hover:brightness-105',
    selectedButtonClass: 'bg-gradient-to-r from-purple-900 via-rose-700 to-orange-600 text-white',
    sampleIdentifierPlaceholder: 'rep@yourgroup.org',
    icon: Users,
  },
  {
    role: 'member',
    title: 'Member',
    purpose: 'Personal contributions & financial records',
    description:
      'Record your contributions, confirm entries, upload receipts and check your personal settlements.',
    signInTitle: 'Member Sign In',
    signInDescription:
      'Access your contributions, confirmations and personal financial records.',
    photo: APP_PHOTOS.memberCraft,
    imageAlt: 'Woman working in a producer-group craft and food packaging enterprise',
    overlayGradient:
      'bg-gradient-to-t from-teal-950/95 via-sky-800/65 to-rose-700/30',
    cardSurface: 'bg-gradient-to-b from-white to-sky-50/80',
    selectedBorder: 'border-teal-600 ring-4 ring-sky-500/20 shadow-xl scale-[1.01]',
    accentText: 'text-teal-700',
    panelHeaderBg: 'bg-gradient-to-r from-teal-800 via-sky-700 to-rose-600 text-white',
    inputFocusCls: 'border-teal-200 focus:border-teal-600 focus:ring-teal-500/20',
    buttonGradient: 'bg-gradient-to-r from-teal-700 via-sky-600 to-indigo-600 hover:brightness-105',
    selectedButtonClass: 'bg-gradient-to-r from-teal-800 via-sky-700 to-indigo-700 text-white',
    sampleIdentifierPlaceholder: 'priya or +91 98XXX XXXXX',
    icon: UserCheck,
  },
];

const DEMO_MEMBERS = [
  { id: 'mem_priya', label: 'Priya (Demo Member · 50 boxes)' },
  { id: 'mem_neha', label: 'Neha (Demo Member · Dispute & Mismatch)' },
  { id: 'mem_asha', label: 'Asha (Demo Member · 44 boxes)' },
  { id: 'mem_meena', label: 'Meena (Demo Member · Duplicate Flag)' },
  { id: 'mem_kavita', label: 'Kavita (Demo Member · Missing Receipt)' },
];

export const RoleLoginPage: React.FC<RoleLoginPageProps> = ({
  initialRole,
  onBackLanding,
  onAuthenticated,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(
    initialRole || null
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [memberId, setMemberId] = useState('mem_priya');
  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const firebaseConfigured = Boolean(
    auth?.app?.options?.apiKey && auth?.app?.options?.authDomain
  );
  const [firebaseReachable, setFirebaseReachable] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    if (!firebaseConfigured) {
      setFirebaseReachable(false);
      return;
    }
    testConnection()
      .then((ok) => {
        if (active) setFirebaseReachable(ok);
      })
      .catch(() => {
        if (active) setFirebaseReachable(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseConfigured]);

  const activeCard = ROLE_CARDS.find((c) => c.role === selectedRole) || null;

  const handleSelectRole = (card: RoleCardConfig) => {
    setSelectedRole(card.role);
    setError(null);
    setInfoMsg(null);
  };

  const handleFillPrototypeSession = () => {
    if (!activeCard) return;
    setIdentifier(`demo.${activeCard.role}@sakhiudyog.demo`);
    setPassword('prototype-session');
    setError(null);
    setInfoMsg('Sample prototype session details filled for local testing.');
  };

  const handlePrototypeSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) {
      setError('Please select a role first.');
      return;
    }

    if (authTab === 'forgot') {
      if (!identifier.trim()) {
        setError('Enter your registered email or username to view recovery guidance.');
        return;
      }
      setError(null);
      setInfoMsg(
        'Google-linked accounts recover passwords via Google Account Recovery. For Local Prototype Mode, enter any 4+ character session password or click "Use Sample Prototype Inputs".'
      );
      return;
    }

    if (authTab === 'signup' && displayName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters) to create an account.');
      return;
    }

    if (!identifier.trim()) {
      setError('Please enter your email or username.');
      return;
    }

    if (!password.trim() || password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      const session = await apiClient.loginRole({
        role: selectedRole,
        identifier: identifier.trim(),
        memberId: selectedRole === 'member' ? memberId : undefined,
        displayName: displayName.trim() || undefined,
        authMode: 'local_prototype',
      });
      setInfoMsg(`Signed in as ${session.displayName}. Opening ${activeCard?.title} dashboard...`);
      apiClient.setToken(session.token);
      onAuthenticated(session, rememberMe);
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Please check your entries and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!selectedRole) {
      setError('Please select one of the four roles first.');
      return;
    }
    if (!firebaseConfigured) {
      setError('Firebase Authentication is not configured in this environment.');
      return;
    }
    setLoading(true);
    setError(null);
    setInfoMsg(null);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const user = result.user;
      const session = await apiClient.loginRole({
        role: selectedRole,
        identifier: user.email || user.uid,
        memberId: selectedRole === 'member' ? memberId : undefined,
        displayName: user.displayName || user.email || undefined,
        authMode: 'firebase_google',
      });
      await syncUserProfileToFirestore({
        role: session.role,
        displayName: session.displayName,
        groupId: session.groupId,
        memberId: session.memberId,
      }).catch((syncErr) => {
        console.warn('Firestore profile sync skipped:', syncErr);
      });
      setInfoMsg(`Signed in with Google as ${session.displayName}.`);
      apiClient.setToken(session.token);
      onAuthenticated(session, rememberMe);
    } catch (err: any) {
      setError(
        err?.message ||
          'Google sign-in was cancelled or blocked by the popup blocker. You can still sign in using the form above.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-[#EEF2FF] via-[#FAF5FF] to-[#FFF1F2] text-slate-900">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-purple-100/80 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="h-1 w-full bg-gradient-to-r from-blue-700 via-purple-600 via-rose-500 to-teal-500" />
        <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-6 px-5 py-3.5 sm:px-8 lg:px-10">
          <BrandLogo variant="dark" size="md" />
          <button
            type="button"
            onClick={onBackLanding}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2 text-sm font-bold text-indigo-800 transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1520px] flex-1 px-5 py-6 sm:px-8 lg:px-10 lg:py-8">
        {/* Vibrant Multi-Colour Welcome Banner */}
        <PhotoBanner
          src={APP_PHOTOS.loginWelcomeGroup}
          alt="Indian women working together in a producer group workshop"
          gradientOverlayClass="bg-gradient-to-r from-[#0B1437]/95 via-purple-900/85 via-rose-800/72 to-amber-700/60"
          minHeightClass="min-h-[160px]"
          className="mb-7 shadow-lg"
        >
          <div className="flex flex-col justify-center px-6 py-6 sm:px-8 lg:px-10 text-white">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 text-xs font-semibold text-amber-200 mb-2">
              <Sparkles className="h-3.5 w-3.5" />
              Role-Based Access Workspace
            </span>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-balance">
              Welcome to HisaabSaathi
            </h1>
            <p className="mt-1.5 text-sm sm:text-base font-medium text-cyan-100 max-w-3xl">
              Select your role to securely access your group&apos;s financial reconciliation workspace.
            </p>
            <p className="mt-1 text-xs sm:text-sm text-purple-100/90 max-w-3xl">
              Manage contributions, verify expenses, resolve discrepancies and track transparent settlements.
            </p>
          </div>
        </PhotoBanner>

        {/* Wide Two-Column Layout: ~55% Role Cards Grid | ~45% Prominent Login Panel */}
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-[1.22fr_1fr] lg:items-stretch">
          {/* LEFT COLUMN — 2 x 2 Role Selection Grid */}
          <section aria-labelledby="role-selection-heading" className="flex flex-col">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="role-selection-heading"
                className="font-display text-lg sm:text-xl font-bold text-slate-900"
              >
                Choose Your Workspace Role
              </h2>
              <span className="text-xs sm:text-sm font-medium text-indigo-700">
                Select one role to load its dedicated sign-in form
              </span>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-5 sm:grid-cols-2">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                const isSelected = selectedRole === card.role;
                return (
                  <div
                    key={card.role}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectRole(card)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectRole(card);
                      }
                    }}
                    className={`group flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                      card.cardSurface
                    } ${
                      isSelected
                        ? card.selectedBorder
                        : 'border-slate-200/90 shadow-md hover:border-indigo-300 hover:shadow-lg'
                    }`}
                  >
                    {/* Large Role Photograph Header */}
                    <div className="relative h-48 sm:h-52 w-full overflow-hidden bg-slate-900">
                      <img
                        src={card.photo}
                        alt={card.imageAlt}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className={`absolute inset-0 ${card.overlayGradient}`} />

                      <div className="relative z-10 flex h-full flex-col justify-between p-5 text-white">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/30 shadow-sm">
                            <Icon className="h-5 w-5 text-white" />
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-bold text-slate-900 shadow-md">
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                              Selected
                            </span>
                          )}
                        </div>

                        <div>
                          <p className="text-xs font-semibold text-white/90">
                            {card.purpose}
                          </p>
                          <h3 className="font-display text-2xl font-bold tracking-tight mt-0.5">
                            {card.title}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {/* Card Body + Action */}
                    <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                      <p className="text-sm leading-relaxed text-slate-700">
                        {card.description}
                      </p>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectRole(card);
                        }}
                        className={`w-full min-h-[44px] rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-all whitespace-nowrap ${
                          isSelected
                            ? card.selectedButtonClass
                            : card.buttonGradient
                        }`}
                      >
                        {isSelected ? `Selected: ${card.title}` : `Select ${card.title}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* RIGHT COLUMN — Prominent Colourful Login Panel */}
          <section
            aria-labelledby="login-panel-heading"
            className="flex flex-col"
          >
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2
                id="login-panel-heading"
                className="font-display text-lg sm:text-xl font-bold text-slate-900"
              >
                Role Sign In
              </h2>
              <span
                className={`text-xs sm:text-sm font-semibold ${
                  activeCard ? activeCard.accentText : 'text-slate-600'
                }`}
              >
                {activeCard ? activeCard.title : 'Awaiting role selection'}
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-white via-[#F5F3FF]/70 to-[#FFF7ED]/70 shadow-lg">
              {!activeCard ? (
                <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
                  <div>
                    <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-500 text-white shadow-sm">
                      <Lock className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 font-display text-2xl font-bold text-slate-900">
                      Select a Role to Sign In
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      Choose Administrator, Treasurer, Group Representative, or Member on the left to open your dedicated sign-in form. Access and financial visibility are scoped to the role you choose.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-purple-800">
                      Quick Role Selection
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
                      {ROLE_CARDS.map((card) => {
                        const Icon = card.icon;
                        return (
                          <button
                            key={card.role}
                            type="button"
                            onClick={() => handleSelectRole(card)}
                            className={`flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-sm ${card.cardSurface}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-white shrink-0 ${card.buttonGradient}`}>
                                <Icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900">
                                  {card.title}
                                </div>
                                <div className="text-xs text-slate-600 truncate">
                                  {card.purpose}
                                </div>
                              </div>
                            </div>
                            <span className={`text-xs font-bold shrink-0 ${card.accentText}`}>
                              Select →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 border-t border-indigo-100 pt-4">
                    Each role opens its own workspace after verification.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    {/* Vibrant Selected Role Header Strip */}
                    <div className={`px-6 py-5 sm:px-8 ${activeCard.panelHeaderBg}`}>
                      <div className="flex items-start gap-3.5">
                        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 text-white">
                          <activeCard.icon className="h-6 w-6" />
                        </span>
                        <div>
                          <h3 className="font-display text-2xl font-bold text-white">
                            {activeCard.signInTitle}
                          </h3>
                          <p className="mt-1 text-sm text-white/90">
                            {activeCard.signInDescription}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 sm:p-8 pt-6">
                      {/* Segmented Auth Mode Tabs */}
                      <div
                        className="grid grid-cols-3 gap-1.5 rounded-xl bg-indigo-100/70 p-1.5 text-xs font-bold"
                        role="tablist"
                        aria-label="Authentication actions"
                      >
                        {(
                          [
                            { id: 'signin', label: 'Sign In' },
                            { id: 'signup', label: 'Create Account' },
                            { id: 'forgot', label: 'Forgot Password' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={authTab === t.id}
                            onClick={() => {
                              setAuthTab(t.id);
                              setError(null);
                              setInfoMsg(null);
                            }}
                            className={`min-h-[38px] rounded-lg px-3 py-2 transition-all whitespace-nowrap ${
                              authTab === t.id
                                ? `${activeCard.selectedButtonClass} shadow-xs`
                                : 'text-slate-700 hover:bg-white/60 hover:text-slate-900'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      {/* Primary Login Form */}
                      <form onSubmit={handlePrototypeSignIn} className="mt-5 space-y-4">
                        {selectedRole === 'member' && (
                          <div>
                            <label
                              htmlFor="member-profile-select"
                              className={`block text-xs font-bold mb-1.5 ${activeCard.accentText}`}
                            >
                              Member Profile (Sakhi Udyog Demo)
                            </label>
                            <select
                              id="member-profile-select"
                              value={memberId}
                              onChange={(e) => setMemberId(e.target.value)}
                              className={`w-full min-h-[46px] rounded-xl border bg-white px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${activeCard.inputFocusCls}`}
                            >
                              {DEMO_MEMBERS.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {authTab === 'signup' && (
                          <div>
                            <label
                              htmlFor="auth-fullname"
                              className={`block text-xs font-bold mb-1.5 ${activeCard.accentText}`}
                            >
                              Full Name
                            </label>
                            <input
                              id="auth-fullname"
                              type="text"
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              placeholder="Enter your full name"
                              className={`w-full min-h-[46px] rounded-xl border bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${activeCard.inputFocusCls}`}
                            />
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="auth-identifier"
                            className={`block text-xs font-bold mb-1.5 ${activeCard.accentText}`}
                          >
                            Email or Username
                          </label>
                          <input
                            id="auth-identifier"
                            type="text"
                            autoComplete="username"
                            value={identifier}
                            onChange={(e) => setIdentifier(e.target.value)}
                            placeholder={activeCard.sampleIdentifierPlaceholder}
                            className={`w-full min-h-[46px] rounded-xl border bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${activeCard.inputFocusCls}`}
                          />
                        </div>

                        {authTab !== 'forgot' && (
                          <div>
                            <label
                              htmlFor="auth-password"
                              className={`block text-xs font-bold mb-1.5 ${activeCard.accentText}`}
                            >
                              Password
                            </label>
                            <div className="relative">
                              <input
                                id="auth-password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete={
                                  authTab === 'signup' ? 'new-password' : 'current-password'
                                }
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter at least 4 characters"
                                className={`w-full min-h-[46px] rounded-xl border bg-white px-4 py-2.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${activeCard.inputFocusCls}`}
                              />
                              <button
                                type="button"
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Remember Me + Optional Prototype Sample Fill */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={rememberMe}
                              onChange={(e) => setRememberMe(e.target.checked)}
                              className="h-4 w-4 rounded border-indigo-300 text-indigo-700 focus:ring-indigo-600"
                            />
                            Remember Me
                          </label>
                          <button
                            type="button"
                            onClick={handleFillPrototypeSession}
                            className={`text-xs font-bold underline underline-offset-2 whitespace-nowrap ${activeCard.accentText}`}
                          >
                            Use Sample Prototype Inputs
                          </button>
                        </div>

                        {error && (
                          <div
                            role="alert"
                            className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900"
                          >
                            {error}
                          </div>
                        )}
                        {infoMsg && (
                          <div
                            role="status"
                            className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
                          >
                            {infoMsg}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading}
                          className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-white shadow-md transition-all disabled:opacity-60 ${activeCard.buttonGradient}`}
                        >
                          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                          {loading
                            ? 'Signing In...'
                            : authTab === 'forgot'
                            ? 'View Recovery Instructions'
                            : authTab === 'signup'
                            ? 'Create Account & Sign In'
                            : `Sign In as ${activeCard.title}`}
                        </button>
                      </form>

                      {/* Secondary Google Firebase Authentication Option */}
                      <div className="mt-6 border-t border-indigo-100 pt-5 space-y-3">
                        <div className="relative flex items-center justify-center">
                          <span className="bg-transparent px-3 text-xs font-semibold text-slate-500">
                            Or continue with Google
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={loading || !firebaseConfigured}
                          onClick={handleGoogleSignIn}
                          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition-colors hover:border-indigo-400 hover:bg-indigo-50/70 disabled:opacity-50"
                        >
                          <Building2 className="h-4 w-4 text-blue-700" />
                          Sign in with Google as {activeCard.title}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Compact Bottom Authentication Status Strip */}
        <footer className="mt-8 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-white via-indigo-50/50 to-purple-50/50 px-5 py-4 sm:px-6 shadow-xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-bold text-indigo-950">Authentication Status</span>
              <span>
                Firebase Authentication:{' '}
                <strong className="font-semibold text-slate-900">
                  {firebaseConfigured
                    ? firebaseReachable === false
                      ? 'Configured (Offline Fallback)'
                      : 'Configured (Google Sign-In)'
                    : 'Not Configured'}
                </strong>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-indigo-300">
                |
              </span>
              <span>
                Prototype Session:{' '}
                <strong className="font-semibold text-emerald-800">Available</strong>
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Prototype access uses local session authentication. External password verification is not enabled.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
};
