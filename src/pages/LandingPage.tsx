import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Landmark,
  Mic,
  Package,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { APP_PHOTOS, PhotoBanner } from '../components/PhotoBanner.tsx';
import { UserRole } from '../types/hisaab.ts';

interface LandingPageProps {
  onNavigateLogin: (preselectRole?: UserRole) => void;
}

const NAV_LINKS = [
  { id: 'home', label: 'Home', hoverCls: 'hover:text-blue-700 hover:bg-blue-50' },
  { id: 'about', label: 'About', hoverCls: 'hover:text-purple-700 hover:bg-purple-50' },
  { id: 'how-it-works', label: 'How It Works', hoverCls: 'hover:text-teal-700 hover:bg-teal-50' },
  { id: 'features', label: 'Features', hoverCls: 'hover:text-rose-700 hover:bg-rose-50' },
  { id: 'impact', label: 'Impact', hoverCls: 'hover:text-emerald-700 hover:bg-emerald-50' },
  { id: 'contact', label: 'Contact', hoverCls: 'hover:text-amber-700 hover:bg-amber-50' },
] as const;

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigateLogin }) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [demoInput, setDemoInput] = useState(
    'Order HS-024 mein 500 rupay transport kharch hua'
  );
  const [demoResult, setDemoResult] = useState<any>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const runPublicVoiceDemo = async (text = demoInput) => {
    setDemoLoading(true);
    try {
      const res = await fetch('/api/voice/public-demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text, language: 'hi-IN' }),
      });
      const data = await res.json();
      setDemoResult(data);
    } catch {
      setDemoResult({
        intent: 'record_expense',
        readbackConfirmation:
          'Order HS-024 ke liye ₹500 transport expense record karna hai. Kya yeh sahi hai?',
      });
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F5F7FF] via-white to-[#FFF9F5] text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-indigo-100/80 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="h-1 w-full bg-gradient-to-r from-blue-600 via-purple-600 via-rose-500 to-amber-500" />
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-5 px-6 py-3.5 sm:px-10 min-h-[72px]">
          <a
            href="#home"
            onClick={() => setActiveNav('home')}
            className="shrink-0"
          >
            <BrandLogo variant="dark" size="md" />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1.5 text-[15px] font-semibold text-slate-700"
          >
            {NAV_LINKS.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={() => setActiveNav(item.id)}
                  className={`rounded-xl px-3.5 py-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs'
                      : item.hoverCls
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateLogin()}
              className="hidden sm:inline-flex items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 min-h-[42px] text-sm font-bold text-indigo-800 hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigateLogin()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 via-purple-700 to-rose-600 px-5 py-2.5 min-h-[42px] text-sm font-bold text-white shadow-md hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Midnight Blue + Royal Purple + Magenta + Coral over SHG Workshop Photo */}
      <section id="home" className="relative overflow-hidden bg-[#0A1128] text-white">
        <img
          src={APP_PHOTOS.heroWorkshop}
          alt="Indian women producer group members packing collective spice orders in a cooperative workshop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B1437]/95 via-[#3B0764]/82 to-[#881337]/72" />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -top-24 -right-20 h-96 w-96 rounded-full bg-fuchsia-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-ambient-drift pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl"
        />

        <div className="relative z-10 mx-auto max-w-[1600px] px-6 py-14 sm:px-10 lg:py-20">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="inline-flex w-fit items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3.5 py-1.5 text-sm font-semibold tracking-wide text-cyan-200 mb-4">
                <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                Voice-First Evidence-Based Financial Reconciliation for Producer Groups
              </p>
              <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.5rem] [text-wrap:balance]">
                Every Contribution Counts.{' '}
                <span className="bg-gradient-to-r from-cyan-300 via-amber-200 to-rose-300 bg-clip-text text-transparent">
                  Every Transaction Is Accounted For.
                </span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-100 sm:text-lg">
                A voice-first financial reconciliation platform helping women-led
                producer groups verify collective orders, compare receipts,
                resolve discrepancies, and manage transparent settlements.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onNavigateLogin()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 px-6 py-3.5 min-h-[48px] text-[15px] font-bold text-slate-950 shadow-lg hover:brightness-105 transition-all whitespace-nowrap"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/40 bg-white/10 px-6 py-3.5 min-h-[48px] text-[15px] font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap"
                >
                  Explore How It Works
                </a>
              </div>

              {/* Multi-Colour Sample Order Preview Strip */}
              <div className="mt-10 rounded-2xl border border-white/20 bg-slate-950/70 p-5 backdrop-blur-md shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3 text-sm">
                  <span className="font-semibold text-cyan-200">
                    Sample Collective Order · Sakhi Udyog Producer Group (Demo)
                  </span>
                  <span className="font-mono font-bold text-amber-300">Order HS-024</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5 text-sm">
                  <div className="rounded-xl border border-blue-400/30 bg-blue-950/55 p-3">
                    <div className="text-blue-200 text-xs font-semibold">Collective Order</div>
                    <div className="mt-1 font-mono tabular-nums font-bold text-white">
                      ₹20,000
                    </div>
                    <div className="text-xs text-cyan-300 mt-0.5">200 boxes agreed</div>
                  </div>
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/55 p-3">
                    <div className="text-emerald-200 text-xs font-semibold">Contribution</div>
                    <div className="mt-1 font-mono tabular-nums font-bold text-white">
                      Priya · 50
                    </div>
                    <div className="text-xs text-emerald-300 inline-flex items-center gap-1 mt-0.5">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirmed
                    </div>
                  </div>
                  <div className="rounded-xl border border-teal-400/30 bg-teal-950/55 p-3">
                    <div className="text-teal-200 text-xs font-semibold">Verified Expense</div>
                    <div className="mt-1 font-mono tabular-nums font-bold text-teal-200">
                      ₹8,000
                    </div>
                    <div className="text-xs text-slate-200 mt-0.5">4 matched bills</div>
                  </div>
                  <div className="rounded-xl border border-rose-400/30 bg-rose-950/55 p-3">
                    <div className="text-rose-200 text-xs font-semibold">Discrepancy</div>
                    <div className="mt-1 font-semibold text-rose-200 inline-flex items-center gap-1">
                      <AlertCircle className="h-4 w-4" /> Open Review
                    </div>
                    <div className="text-xs text-rose-100/80 mt-0.5">Mismatch flagged</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 rounded-xl border border-amber-400/30 bg-amber-950/55 p-3">
                    <div className="text-amber-200 text-xs font-semibold">Distributable</div>
                    <div className="mt-1 font-mono tabular-nums font-bold text-amber-300">
                      ₹12,000
                    </div>
                    <div className="text-xs text-amber-100/90 mt-0.5">Across 5 members</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Voice Entry Preview Card */}
            <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-fuchsia-300/30 bg-gradient-to-br from-[#1E1B4B]/90 via-[#31105E]/88 to-[#132247]/92 p-7 backdrop-blur-md shadow-2xl">
              <div>
                <div className="flex items-center justify-between border-b border-white/15 pb-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Try Voice Entry &amp; Readback
                    </h2>
                    <p className="text-sm text-purple-200 mt-0.5">
                      Preview Hindi, Marathi &amp; Hinglish parsing with mandatory confirmation
                    </p>
                  </div>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-cyan-500 text-white shadow-md shrink-0">
                    <Mic className="h-5 w-5" />
                  </span>
                </div>

                <div className="mt-5 space-y-4">
                  <label className="block text-sm font-semibold text-cyan-200">
                    Spoken Phrase
                  </label>
                  <textarea
                    rows={3}
                    value={demoInput}
                    onChange={(e) => setDemoInput(e.target.value)}
                    className="w-full rounded-xl border border-purple-300/30 bg-slate-950/75 px-4 py-3 text-[15px] text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const t = 'Order HS-024 mein 500 rupay transport kharch hua';
                        setDemoInput(t);
                        runPublicVoiceDemo(t);
                      }}
                      className="rounded-xl border border-purple-300/30 bg-purple-500/20 px-3.5 py-2 min-h-[40px] text-sm font-medium text-purple-100 hover:bg-purple-500/35"
                    >
                      Transport ₹500
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const t = 'Priya ne 50 haldi boxes pack kiye HS-024 ke liye';
                        setDemoInput(t);
                        runPublicVoiceDemo(t);
                      }}
                      className="rounded-xl border border-rose-300/30 bg-rose-500/20 px-3.5 py-2 min-h-[40px] text-sm font-medium text-rose-100 hover:bg-rose-500/35"
                    >
                      50 Boxes Contribution
                    </button>
                    <button
                      type="button"
                      onClick={() => runPublicVoiceDemo()}
                      disabled={demoLoading}
                      className="ml-auto rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 min-h-[40px] text-sm font-bold text-slate-950 hover:brightness-105 disabled:opacity-50"
                    >
                      {demoLoading ? 'Checking...' : 'Preview Parse'}
                    </button>
                  </div>

                  {demoResult && (
                    <div className="rounded-xl border border-cyan-400/40 bg-cyan-950/55 p-4 text-sm space-y-1.5">
                      <div className="font-semibold text-cyan-200">
                        Detected: {String(demoResult.intent || '').replace('_', ' ')} ·{' '}
                        {demoResult.orderCode || 'HS-024'}
                      </div>
                      <div className="text-white">
                        {demoResult.readbackConfirmation || demoResult.clarificationPrompt}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 rounded-xl border border-emerald-400/35 bg-gradient-to-r from-emerald-950/75 to-teal-950/75 p-4">
                <div className="flex items-center justify-between text-sm text-emerald-200">
                  <span className="font-semibold">Deterministic Formula Preview</span>
                  <span className="font-mono font-bold text-amber-300">HS-024 (Sample)</span>
                </div>
                <p className="mt-1.5 text-sm text-slate-100">
                  Received ₹20,000 − Verified Expenses ₹8,000 ={' '}
                  <span className="font-mono font-bold text-amber-300">
                    ₹12,000 Distributable Surplus
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About: The Reconciliation Gap */}
      <section id="about" className="mx-auto max-w-[1600px] px-6 py-16 sm:px-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-purple-700 mb-2">
                01. Why Collective Order Reconciliation Matters
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                Collective orders create shared income, yet paper records leave payouts disputed.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-700">
                When a women-led Self-Help Group fulfils an institutional order,
                members work across homes, raw materials come from multiple local
                vendors, and transport slips often go missing. Before payout day,
                groups need one clear place to reconcile what was produced, spent,
                verified, and owed.
              </p>
            </div>

            <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-purple-50 to-sky-50 p-5 shadow-xs">
              <h3 className="font-display text-base font-bold text-indigo-950">
                Built to Complement Existing SHG Systems
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-indigo-900">
                HisaabSaathi does not replace bank savings ledgers or federation
                bookkeeping. It fills the operational gap for individual
                collective customer orders—from spoken contribution logs to
                audit-ready closure passports.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {[
              {
                title: 'Missing & Mismatched Bills',
                desc: 'Handwritten chits and cash purchases diverge from entered totals, slowing treasurer verification.',
                cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 to-orange-50/70 text-rose-950',
                iconWrap: 'bg-gradient-to-br from-rose-600 to-orange-500 text-white',
                icon: AlertCircle,
              },
              {
                title: 'Unconfirmed Member Counts',
                desc: 'Producers often discover recorded quantities only on payout day, causing avoidable misunderstandings.',
                cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 to-yellow-50/80 text-amber-950',
                iconWrap: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white',
                icon: ClipboardCheck,
              },
              {
                title: 'Silent Register Edits',
                desc: 'Overwriting figures in notebooks erases who changed an amount and why.',
                cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 to-fuchsia-50/70 text-purple-950',
                iconWrap: 'bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white',
                icon: ShieldAlert,
              },
              {
                title: 'Unclear Payout Splits',
                desc: 'Without comparing allocation methods side-by-side, groups cannot verify fair distribution before approval.',
                cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/80 text-emerald-950',
                iconWrap: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white',
                icon: Scale,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className={`rounded-2xl border p-6 shadow-xs transition-transform duration-200 hover:-translate-y-0.5 ${item.cardCls}`}
                >
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl shadow-xs mb-4 ${item.iconWrap}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-display text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed opacity-90">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Core Platform Features: Rich Multi-Colour Cards */}
      <section
        id="features"
        className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F2942] py-16 text-white"
      >
        <div className="mx-auto max-w-[1600px] px-6 sm:px-10">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-wider text-cyan-300 mb-2">
              02. Platform Features
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Seven Safeguards Built for Collective Financial Trust
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Mic,
                title: 'Voice Assistant',
                desc: 'Capture contributions, expenses, and queries in Hindi, Marathi, and Hinglish with explicit readback confirmation before saving.',
                cardCls:
                  'border-fuchsia-400/35 bg-gradient-to-br from-purple-900/90 via-fuchsia-900/70 to-blue-900/80',
                iconCls: 'bg-gradient-to-br from-fuchsia-500 to-blue-500 text-white',
              },
              {
                icon: Package,
                title: 'Collective Order Management',
                desc: 'Track buyer orders, agreed contract values, actual receipts, and batch delivery progress in one shared workspace.',
                cardCls:
                  'border-cyan-400/35 bg-gradient-to-br from-blue-900/90 via-indigo-900/80 to-cyan-900/75',
                iconCls: 'bg-gradient-to-br from-blue-500 to-cyan-400 text-slate-950',
              },
              {
                icon: UserCheck,
                title: 'Member Contributions & Confirmations',
                desc: 'Every member reviews, confirms, or disputes their own recorded batch quantities prior to settlement approval.',
                cardCls:
                  'border-emerald-400/35 bg-gradient-to-br from-emerald-900/90 via-teal-900/75 to-lime-900/60',
                iconCls: 'bg-gradient-to-br from-emerald-400 to-lime-400 text-slate-950',
              },
              {
                icon: FileCheck2,
                title: 'Expense Verification & Receipt OCR',
                desc: 'Upload supplier bills so assistive OCR compares receipt amounts against entered expenses—never auto-approving without Treasurer review.',
                cardCls:
                  'border-amber-400/35 bg-gradient-to-br from-slate-900/95 via-amber-900/70 to-orange-900/75',
                iconCls: 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950',
              },
              {
                icon: ShieldAlert,
                title: 'Discrepancy Management',
                desc: 'Automatically isolate amount mismatches, missing receipts, duplicate candidates, and member disputes with audit-logged resolution.',
                cardCls:
                  'border-rose-400/35 bg-gradient-to-br from-rose-950/90 via-red-900/75 to-amber-900/70',
                iconCls: 'bg-gradient-to-br from-rose-500 to-amber-500 text-white',
              },
              {
                icon: Scale,
                title: 'Settlement What-If Simulator',
                desc: 'Compare equal, quantity-based, contribution-value, and weighted payout distributions deterministically before locking payouts.',
                cardCls:
                  'border-teal-400/35 bg-gradient-to-br from-emerald-950/90 via-teal-900/80 to-amber-900/60',
                iconCls: 'bg-gradient-to-br from-teal-400 to-amber-300 text-slate-950',
              },
              {
                icon: FileText,
                title: 'Digital Order Closure Passport',
                desc: 'Export an audit-ready 17-section PDF summarizing revenues, verified bills, corrections, approvals, disbursements, and open exceptions.',
                cardCls:
                  'lg:col-span-2 border-indigo-400/35 bg-gradient-to-r from-indigo-900/90 via-violet-900/80 to-sky-900/80',
                iconCls: 'bg-gradient-to-br from-indigo-400 to-sky-300 text-slate-950',
              },
            ].map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className={`rounded-2xl border p-6 flex flex-col justify-between shadow-lg transition-transform duration-200 hover:-translate-y-0.5 ${cap.cardCls}`}
                >
                  <div>
                    <span
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-xl shadow-sm ${cap.iconCls}`}
                    >
                      <Icon className="h-6 w-6" />
                    </span>
                    <h3 className="mt-4 font-display text-lg font-bold text-white">
                      {cap.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-100/90 leading-relaxed">
                      {cap.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works (6-Step Colourful Collective Order Workflow) */}
      <section id="how-it-works" className="mx-auto max-w-[1600px] px-6 py-16 sm:px-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5">
            <PhotoBanner
              src={APP_PHOTOS.confirmationsMeeting}
              alt="Women producer group members sitting together reviewing collective batch counts and settlements"
              gradientOverlayClass="bg-gradient-to-t from-[#1E1B4B]/92 via-purple-900/45 to-teal-900/20"
              minHeightClass="min-h-[460px]"
            >
              <div className="flex h-full min-h-[460px] flex-col justify-end p-7 text-white">
                <span className="inline-flex w-fit items-center rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold uppercase tracking-wider text-slate-950 mb-3">
                  Shared Source of Truth
                </span>
                <p className="font-display text-2xl sm:text-3xl font-bold leading-snug">
                  Every member sees the same verified order math—while personal payout details stay private.
                </p>
              </div>
            </PhotoBanner>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-teal-700 mb-1">
                03. How It Works
              </p>
              <h2 className="font-display text-3xl font-bold text-slate-900">
                Six Steps From Collective Order to Closure Passport
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                {
                  step: '01',
                  title: 'Create Order',
                  body: 'Representative creates the collective order, buyer reference, agreed value, and member roster.',
                  cardCls: 'border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50/70',
                  badgeCls: 'bg-gradient-to-br from-blue-700 to-cyan-600 text-white',
                },
                {
                  step: '02',
                  title: 'Record Contributions',
                  body: 'Speak or enter member batch outputs and let each producer confirm or dispute counts directly.',
                  cardCls: 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50/70',
                  badgeCls: 'bg-gradient-to-br from-emerald-600 to-teal-600 text-white',
                },
                {
                  step: '03',
                  title: 'Verify Expenses',
                  body: 'Upload receipts so assistive OCR compares bills against entered expenses for Treasurer review.',
                  cardCls: 'border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50/70',
                  badgeCls: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
                },
                {
                  step: '04',
                  title: 'Resolve Discrepancies',
                  body: 'Review mismatches, missing receipts, duplicate candidates, and member disputes with audit logs.',
                  cardCls: 'border-rose-200 bg-gradient-to-br from-rose-50 to-pink-50/70',
                  badgeCls: 'bg-gradient-to-br from-rose-600 to-red-600 text-white',
                },
                {
                  step: '05',
                  title: 'Approve Settlement',
                  body: 'Simulate allocation methods deterministically, lock the approved rule, and record UPI/bank payouts.',
                  cardCls: 'border-purple-200 bg-gradient-to-br from-purple-50 to-fuchsia-50/70',
                  badgeCls: 'bg-gradient-to-br from-purple-700 to-fuchsia-600 text-white',
                },
                {
                  step: '06',
                  title: 'Generate Order Passport',
                  body: 'Download the complete PDF financial statement disclosing all verified totals and any open exceptions.',
                  cardCls: 'border-indigo-200 bg-gradient-to-br from-indigo-50 to-sky-50/70',
                  badgeCls: 'bg-gradient-to-br from-indigo-700 to-blue-700 text-white',
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className={`flex gap-4 rounded-2xl border p-5 shadow-xs transition-transform duration-200 hover:-translate-y-0.5 ${s.cardCls}`}
                >
                  <span
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl font-mono text-sm font-bold shrink-0 shadow-xs ${s.badgeCls}`}
                  >
                    {s.step}
                  </span>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {s.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                      {s.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Role Overview & Impact */}
      <section
        id="impact"
        className="border-y border-indigo-100 bg-gradient-to-br from-indigo-50/80 via-rose-50/40 to-emerald-50/75 py-16"
      >
        <div className="mx-auto max-w-[1600px] px-6 sm:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-emerald-700 mb-1">
                04. Role-Based Governance &amp; Intended Impact
              </p>
              <h2 className="font-display text-3xl font-bold text-slate-900">
                Four Dedicated Workspaces. Backend-Enforced Access.
              </h2>
            </div>
            <p className="rounded-xl border border-indigo-200 bg-white/90 px-4 py-2 text-sm font-medium text-slate-700 shadow-xs">
              Intended safeguards demonstrated on preloaded Sakhi Udyog Producer Group (Demo)
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                role: 'admin' as const,
                title: 'Administrator',
                scope: 'Oversight & Governance',
                cardCls: 'border-blue-200 bg-gradient-to-b from-white to-blue-50/85',
                iconWrap: 'bg-gradient-to-br from-slate-900 via-blue-700 to-cyan-600 text-white',
                btnCls: 'bg-gradient-to-r from-blue-800 to-indigo-700 text-white hover:opacity-95',
                scopeText: 'text-blue-700',
                desc: 'Manages producer groups, role permissions, system configuration, and platform audit logs.',
                icon: ShieldCheck,
              },
              {
                role: 'treasurer' as const,
                title: 'Treasurer',
                scope: 'Verification & Payouts',
                cardCls: 'border-emerald-200 bg-gradient-to-b from-white to-emerald-50/85',
                iconWrap: 'bg-gradient-to-br from-emerald-800 via-emerald-600 to-amber-500 text-white',
                btnCls: 'bg-gradient-to-r from-emerald-700 to-teal-700 text-white hover:opacity-95',
                scopeText: 'text-emerald-700',
                desc: 'Reviews expenses and receipts, resolves discrepancies, simulates settlements, and records payments.',
                icon: Landmark,
              },
              {
                role: 'representative' as const,
                title: 'Group Representative',
                scope: 'Orders & Approvals',
                cardCls: 'border-purple-200 bg-gradient-to-b from-white to-rose-50/80',
                iconWrap: 'bg-gradient-to-br from-purple-700 via-rose-600 to-orange-500 text-white',
                btnCls: 'bg-gradient-to-r from-purple-700 to-rose-600 text-white hover:opacity-95',
                scopeText: 'text-purple-700',
                desc: 'Creates collective orders, tracks production traceability, reviews member confirmations, and approves closures.',
                icon: Users,
              },
              {
                role: 'member' as const,
                title: 'Member',
                scope: 'Personal Ledger & Voice',
                cardCls: 'border-teal-200 bg-gradient-to-b from-white to-sky-50/85',
                iconWrap: 'bg-gradient-to-br from-teal-700 via-sky-600 to-rose-400 text-white',
                btnCls: 'bg-gradient-to-r from-teal-700 to-sky-700 text-white hover:opacity-95',
                scopeText: 'text-teal-700',
                desc: 'Logs voice contributions, confirms or disputes entries, uploads receipts, and hears settlement explanations.',
                icon: UserCheck,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.role}
                  className={`flex flex-col justify-between rounded-2xl border p-6 shadow-sm transition-transform duration-200 hover:-translate-y-0.5 ${card.cardCls}`}
                >
                  <div>
                    <div className="flex items-center justify-between text-sm mb-4">
                      <span className={`font-bold ${card.scopeText}`}>
                        {card.scope}
                      </span>
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shadow-xs ${card.iconWrap}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-slate-900">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-slate-700">
                      {card.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateLogin(card.role)}
                    className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 min-h-[42px] text-sm font-bold shadow-xs transition-opacity ${card.btnCls}`}
                  >
                    Sign in as {card.title} <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-[1600px] px-6 py-16 sm:px-10">
        <div className="rounded-3xl bg-gradient-to-r from-[#0F172A] via-purple-900 via-rose-800 to-amber-700 p-8 sm:p-12 text-white flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 shadow-xl">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Choose Your Role and Start Reconciling
            </h2>
            <p className="mt-2.5 text-base text-slate-100">
              Walk through collective order HS-024 from spoken contributions and
              receipt matching to deterministic payouts and Order Passport PDF
              export.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateLogin()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-300 to-amber-300 px-6 py-3.5 min-h-[48px] text-[15px] font-bold text-slate-950 hover:brightness-105 transition-all whitespace-nowrap shrink-0 shadow-lg"
          >
            Choose Your Role &amp; Sign In
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Deep Navy + Royal Purple + Indigo Footer */}
      <footer
        id="contact"
        className="border-t border-indigo-900 bg-gradient-to-r from-[#0B1229] via-[#1E1B4B] to-[#31105E] text-white"
      >
        <div className="mx-auto flex max-w-[1600px] flex-col sm:flex-row items-center justify-between gap-4 px-6 py-9 sm:px-10 text-sm">
          <BrandLogo variant="light" size="sm" />
          <p className="text-indigo-200 text-center">
            HisaabSaathi · Every Contribution Counts. Every Transaction Is Accounted For.
          </p>
          <p className="font-medium text-cyan-200">Contact: sakhi-demo@hisaabsaathi.org</p>
        </div>
      </footer>
    </div>
  );
};
