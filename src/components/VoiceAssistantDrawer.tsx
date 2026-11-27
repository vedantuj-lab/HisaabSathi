import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_PHOTOS } from './PhotoBanner.tsx';
import { auth } from '../lib/firebase.ts';
import { apiClient, OfflinePendingItem } from '../services/apiClient.ts';
import {
  persistNotificationToFirestore,
  persistVoiceSessionToFirestore,
} from '../services/firebaseSync.ts';
import {
  AuthSession,
  HisaabWorkspaceState,
  UserRole,
  VoiceActionDraft,
  VoiceConversationContext,
  VoiceConverseResponse,
  VoiceLanguage,
  VoiceProviderStatus,
} from '../types/hisaab.ts';
import {
  isBrowserSpeechAvailable,
  isMediaRecorderAvailable,
  pauseAudioPlayback,
  resumeAudioPlayback,
  speakResponseAudio,
  startBrowserSpeechRecognition,
  startServerAudioRecording,
  stopAllAudio,
} from '../voice/voiceService.ts';

type AssistantState =
  | 'Ready'
  | 'Listening'
  | 'Processing'
  | 'Waiting for Confirmation'
  | 'Saving'
  | 'Completed'
  | 'Error';

type AudioPlaybackState = 'idle' | 'playing' | 'paused';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  response?: VoiceConverseResponse;
  actionSavedSummary?: string;
}

interface VoiceAssistantDrawerProps {
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  onRefresh: () => Promise<void>;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  variant?: 'drawer' | 'page';
}

const ROLE_DISPLAY_LABEL: Record<UserRole, string> = {
  admin: 'Administrator',
  treasurer: 'Treasurer',
  representative: 'Group Representative',
  member: 'Producer Member',
};

const ROLE_SAMPLE_PHRASES: Record<
  UserRole,
  { label: string; lang: VoiceLanguage; text: string }[]
> = {
  treasurer: [
    {
      label: 'Transport ₹500 (HI)',
      lang: 'hi-IN',
      text: 'Order HS-024 mein 500 rupay transport kharch hua',
    },
    {
      label: 'Unverified Bills',
      lang: 'hinglish',
      text: 'Kaunse expenses abhi verify nahi hue hain?',
    },
    {
      label: 'Discrepancies HS-024',
      lang: 'hinglish',
      text: 'HS-024 mein kya discrepancy hai?',
    },
    {
      label: 'Distribute Pending?',
      lang: 'hinglish',
      text: 'Kitna amount distribute karna baaki hai?',
    },
  ],
  representative: [
    {
      label: 'Neha 40 Packets (HI)',
      lang: 'hi-IN',
      text: 'Neha ne order HS-024 ke liye 40 boxes banaye',
    },
    {
      label: '25 Boxes (MR)',
      lang: 'mr-IN',
      text: 'HS-024 sathi 25 boxes Meena ne tayar kele',
    },
    {
      label: 'Pending Confirmations',
      lang: 'hinglish',
      text: 'Kaunse contributions confirmation ke liye pending hain?',
    },
    {
      label: 'Produced Count',
      lang: 'hinglish',
      text: 'Order HS-024 mein kitne boxes produce hue?',
    },
  ],
  member: [
    {
      label: 'Log 80 Packets',
      lang: 'hinglish',
      text: 'Maine order HS-024 ke liye 80 boxes banaye',
    },
    {
      label: 'My Pending Entries',
      lang: 'hinglish',
      text: 'Meri pending contribution dikhao',
    },
    {
      label: 'My Settlement (HI)',
      lang: 'hi-IN',
      text: 'HS-024 mein mujhe kitna payment milega?',
    },
    {
      label: 'Dispute Qty (HI)',
      lang: 'hinglish',
      text: 'Yeh quantity galat hai. Maine 80 nahi, 70 boxes banaye the.',
    },
  ],
  admin: [
    {
      label: 'Producer Groups',
      lang: 'hinglish',
      text: 'Kitne producer groups registered hain?',
    },
    {
      label: 'Active Members',
      lang: 'hinglish',
      text: 'Kitne members active hain?',
    },
    {
      label: 'Audit & Corrections',
      lang: 'hinglish',
      text: 'Recent correction activities dikhao',
    },
    {
      label: 'Voice Service Status',
      lang: 'hinglish',
      text: 'Voice service connected hai ya nahi?',
    },
  ],
};

function formatClockTime(isoOrDate: Date | string = new Date()): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const VoiceAssistantDrawer: React.FC<VoiceAssistantDrawerProps> = ({
  session,
  workspace,
  onRefresh,
  isOpen,
  onToggleOpen,
  variant = 'drawer',
}) => {
  const [language, setLanguage] = useState<VoiceLanguage>('hi-IN');
  const [assistantState, setAssistantState] = useState<AssistantState>('Ready');
  const [audioPlaybackState, setAudioPlaybackState] = useState<AudioPlaybackState>('idle');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [inputText, setInputText] = useState('');
  const [lastUtterance, setLastUtterance] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationContext, setConversationContext] = useState<VoiceConversationContext>({});
  const [activeDraft, setActiveDraft] = useState<VoiceActionDraft | null>(null);
  const [draftIdempotencyKey, setDraftIdempotencyKey] = useState<string>('');
  const [isEditingDraft, setIsEditingDraft] = useState(false);

  // Editable draft form fields
  const [draftOrderId, setDraftOrderId] = useState(workspace.orders[0]?.id || 'ord_hs_024');
  const [draftMemberId, setDraftMemberId] = useState(
    session.memberId || workspace.members[0]?.id || 'mem_priya'
  );
  const [draftCategory, setDraftCategory] = useState<
    'raw_materials' | 'packaging' | 'transportation' | 'other_approved'
  >('other_approved');
  const [draftPaymentMethod, setDraftPaymentMethod] = useState<'upi' | 'cash' | 'bank_transfer'>(
    'upi'
  );
  const [draftRef, setDraftRef] = useState('');
  const [draftAmount, setDraftAmount] = useState('');
  const [draftQty, setDraftQty] = useState('');
  const [draftUnit, setDraftUnit] = useState('boxes');
  const [draftProductName, setDraftProductName] = useState('');
  const [draftAgreedValue, setDraftAgreedValue] = useState('');
  const [draftCorrectionText, setDraftCorrectionText] = useState('');

  const [providerInfo, setProviderInfo] = useState<VoiceProviderStatus | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [outbox, setOutbox] = useState<OfflinePendingItem[]>(() =>
    apiClient.getOfflineOutbox()
  );

  const stopListeningRef = useRef<(() => void) | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const currentGroup = useMemo(
    () =>
      workspace.groups.find((g) => g.id === session.groupId)?.name ||
      workspace.groups[0]?.name ||
      'Sakhi Udyog Producer Group',
    [workspace.groups, session.groupId]
  );

  const latestAssistantText = useMemo(() => {
    const rev = [...messages].reverse().find((m) => m.sender === 'assistant');
    return rev?.text || '';
  }, [messages]);

  useEffect(() => {
    apiClient
      .getProviderStatus()
      .then((res) => setProviderInfo(res))
      .catch(() =>
        setProviderInfo({
          bhashiniConfigured: false,
          googleSpeechConfigured: false,
          geminiAvailable: false,
          serverSttConfigured: false,
          activeSttProvider: 'Browser Web Speech API (Local/Offline)',
          activeTtsProvider: 'Browser SpeechSynthesis',
          activeParserProvider: 'Deterministic Multilingual NLU',
          activeProvider: 'Browser Web Speech API Fallback (Offline/Local)',
          supportedLanguages: ['hi-IN', 'mr-IN', 'hinglish', 'en-IN'],
        })
      );
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeDraft]);

  useEffect(() => {
    return () => {
      stopListeningRef.current?.();
      stopAllAudio();
    };
  }, []);

  useEffect(() => {
    const onOnline = async () => {
      if (!simulateOffline && apiClient.getOfflineOutbox().length > 0) {
        const res = await apiClient.flushOfflineOutbox();
        setOutbox(apiClient.getOfflineOutbox());
        if (res.synced > 0) {
          setStatusMessage(`Synced ${res.synced} pending offline record(s) safely.`);
          await onRefresh();
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [simulateOffline, onRefresh]);

  const speakTextIfEnabled = async (text: string, force = false) => {
    if (!text?.trim()) return;
    if (!force && !autoSpeak) return;
    await speakResponseAudio({
      text,
      lang: language,
      tryServerTts: providerInfo?.geminiAvailable
        ? (t, l) => apiClient.requestServerTts(t, l)
        : undefined,
      onStateChange: (s) => setAudioPlaybackState(s),
      onAudioUnavailable: (reason) => setStatusMessage(reason),
    });
  };

  const syncDraftFormFields = (draft: VoiceActionDraft | null | undefined) => {
    if (!draft) return;
    if (draft.orderId) {
      setDraftOrderId(draft.orderId);
    } else if (draft.orderCode) {
      const ord = workspace.orders.find(
        (o) => o.orderCode.toLowerCase() === draft.orderCode!.toLowerCase()
      );
      if (ord) setDraftOrderId(ord.id);
    }
    if (draft.memberId) {
      setDraftMemberId(draft.memberId);
    } else if (draft.memberName) {
      const mem = workspace.members.find(
        (m) => m.name.toLowerCase() === draft.memberName!.toLowerCase()
      );
      if (mem) setDraftMemberId(mem.id);
    }
    setDraftCategory(draft.category || 'other_approved');
    setDraftPaymentMethod(draft.paymentMethod || 'upi');
    setDraftRef(draft.transactionRef || '');
    setDraftAmount(draft.amount ? String(draft.amount) : '');
    setDraftQty(draft.quantity ? String(draft.quantity) : '');
    setDraftUnit(draft.unit || 'boxes');
    setDraftProductName(draft.productName || '');
    setDraftAgreedValue(draft.agreedOrderValue ? String(draft.agreedOrderValue) : '');
    setDraftCorrectionText(draft.proposedCorrection || '');
    setDraftIdempotencyKey(
      `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    );
    setIsEditingDraft(false);
  };

  const handleStopListening = () => {
    stopListeningRef.current?.();
    stopListeningRef.current = null;
    if (assistantState === 'Listening') {
      setAssistantState(activeDraft ? 'Waiting for Confirmation' : 'Ready');
    }
  };

  const handleToggleMic = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (assistantState === 'Listening') {
      handleStopListening();
      return;
    }

    // Stop any active audio output before capturing mic input
    stopAllAudio();
    setAudioPlaybackState('idle');

    const preferServerStt =
      Boolean(providerInfo?.bhashiniConfigured || providerInfo?.googleSpeechConfigured) &&
      isMediaRecorderAvailable();

    if (!preferServerStt && isBrowserSpeechAvailable()) {
      setAssistantState('Listening');
      stopListeningRef.current = startBrowserSpeechRecognition(
        language,
        (res) => {
          stopListeningRef.current = null;
          setInputText(res.transcript);
          if (res.confidence < 0.45) {
            setAssistantState('Ready');
            setErrorMessage(
              'Low audio confidence detected. Please review or edit the transcription before sending.'
            );
          } else {
            handleSendUtterance(res.transcript);
          }
        },
        (errMsg) => {
          stopListeningRef.current = null;
          setAssistantState('Error');
          setErrorMessage(errMsg);
        }
      );
      return;
    }

    if (providerInfo?.serverSttConfigured && isMediaRecorderAvailable()) {
      setAssistantState('Listening');
      stopListeningRef.current = await startServerAudioRecording(
        async (audioBase64, mimeType) => {
          stopListeningRef.current = null;
          setAssistantState('Processing');
          try {
            const stt = await apiClient.transcribeAudio(audioBase64, mimeType, language);
            setInputText(stt.transcript);
            await handleSendUtterance(stt.transcript);
          } catch (err: any) {
            setAssistantState('Error');
            setErrorMessage(
              err?.message || 'Speech transcription failed. Please edit or type below.'
            );
          }
        },
        (errMsg) => {
          stopListeningRef.current = null;
          setAssistantState('Error');
          setErrorMessage(errMsg);
        }
      );
      return;
    }

    setAssistantState('Ready');
    setErrorMessage(
      'Microphone speech recognition is unavailable in this browser/preview frame. Type or choose a sample phrase below to test full AI & ledger flows.'
    );
  };

  const handleSendUtterance = async (textToSend = inputText) => {
    const clean = textToSend.trim();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!clean) {
      setAssistantState('Error');
      setErrorMessage('Please speak or type a message first.');
      return;
    }

    setLastUtterance(clean);
    setInputText('');
    setAssistantState('Processing');

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: clean,
      timestamp: formatClockTime(),
    };
    setMessages((prev) => [...prev, userMsg]);

    if (simulateOffline || !navigator.onLine) {
      setAssistantState('Error');
      const offlineNote =
        'You are in Offline Mode. Live query parsing requires connectivity; if you already have a pending draft open, you can still Confirm & Save it into the Offline Outbox for later sync.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'assistant',
          text: offlineNote,
          timestamp: formatClockTime(),
        },
      ]);
      return;
    }

    try {
      const resp = await apiClient.converseVoice(clean, language, conversationContext);
      setConversationContext(resp.context || {});

      const replyText =
        resp.spokenReply ||
        resp.readbackConfirmation ||
        resp.clarificationPrompt ||
        'Request processed.';

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        sender: 'assistant',
        text: replyText,
        timestamp: formatClockTime(),
        response: resp,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (resp.requiresConfirmation && resp.draft && resp.authorized) {
        setActiveDraft(resp.draft);
        syncDraftFormFields(resp.draft);
        setAssistantState('Waiting for Confirmation');
      } else if (!resp.authorized) {
        setActiveDraft(null);
        setAssistantState('Error');
      } else {
        setActiveDraft(null);
        setAssistantState('Completed');
      }

      if (session.authMode === 'firebase_google' && auth.currentUser) {
        persistVoiceSessionToFirestore({
          language,
          provider: providerInfo?.activeProvider || 'Voice Assistant',
          transcript: clean,
          intent: resp.intent,
          confirmed: false,
        }).catch(() => {});
      }

      speakTextIfEnabled(replyText);
    } catch (err: any) {
      setAssistantState('Error');
      const errTxt = err?.message || 'Unable to process voice request.';
      setErrorMessage(errTxt);
    }
  };

  const handleCancelDraft = () => {
    setActiveDraft(null);
    setIsEditingDraft(false);
    setConversationContext((prev) => ({ ...prev, pendingDraft: null }));
    setAssistantState('Ready');
    setErrorMessage(null);
    const cancelText = 'Action cancelled. Nothing was saved to the ledger.';
    setStatusMessage(cancelText);
    setMessages((prev) => [
      ...prev,
      {
        id: `a_${Date.now()}`,
        sender: 'assistant',
        text: cancelText,
        timestamp: formatClockTime(),
      },
    ]);
  };

  const handleClearConversation = () => {
    stopListeningRef.current?.();
    stopAllAudio();
    setAudioPlaybackState('idle');
    setMessages([]);
    setConversationContext({});
    setActiveDraft(null);
    setErrorMessage(null);
    setStatusMessage(null);
    setLastUtterance('');
    setInputText('');
    setAssistantState('Ready');
  };

  const handleConfirmAndSave = async () => {
    if (!activeDraft) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setAssistantState('Saving');

    const key =
      draftIdempotencyKey ||
      `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const isOffline = simulateOffline || !navigator.onLine;
    const ord = workspace.orders.find((o) => o.id === draftOrderId);

    try {
      let savedSummary = '';

      if (activeDraft.intent === 'record_expense') {
        const amt = Number(draftAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
          setAssistantState('Waiting for Confirmation');
          setErrorMessage('Please enter a valid positive ₹ amount before confirming.');
          return;
        }
        const payload = {
          orderId: draftOrderId,
          memberId: draftMemberId,
          category: draftCategory,
          amount: amt,
          spokenAmount: activeDraft.amount || amt,
          paymentMethod: draftPaymentMethod,
          transactionRef: draftRef || undefined,
          explanation: `Voice entry (${language}): ${activeDraft.notes || lastUtterance}`,
          idempotencyKey: key,
        };
        if (isOffline) {
          const next = apiClient.queueOfflineMutation({
            endpoint: '/api/expenses',
            method: 'POST',
            body: payload,
            label: `Expense ₹${amt} (${payload.category})`,
          });
          setOutbox(next);
          savedSummary = `Queued offline: Expense ₹${amt} (${payload.category}) on ${ord?.orderCode || draftOrderId}.`;
        } else {
          await apiClient.recordExpense(payload);
          await apiClient.markVoiceConfirmed().catch(() => {});
          savedSummary = `Expense saved (₹${amt} · ${draftCategory.replace('_', ' ')} · Awaiting Receipt) on ${ord?.orderCode || draftOrderId}.`;
        }
      } else if (activeDraft.intent === 'record_contribution') {
        const qty = Number(draftQty);
        if (!Number.isFinite(qty) || qty <= 0) {
          setAssistantState('Waiting for Confirmation');
          setErrorMessage('Please enter a positive contribution quantity before confirming.');
          return;
        }
        const payload = {
          orderId: draftOrderId,
          memberId: draftMemberId,
          contributionType: activeDraft.contributionType || 'production',
          quantity: qty,
          unit: draftUnit || ord?.unit || 'boxes',
          financialValue: qty * 100,
          voiceTranscript: activeDraft.notes || lastUtterance,
          idempotencyKey: key,
        };
        if (isOffline) {
          const next = apiClient.queueOfflineMutation({
            endpoint: '/api/contributions',
            method: 'POST',
            body: payload,
            label: `Contribution ${qty} ${payload.unit}`,
          });
          setOutbox(next);
          savedSummary = `Queued offline: Contribution ${qty} ${payload.unit} on ${ord?.orderCode || draftOrderId}.`;
        } else {
          await apiClient.recordContribution(payload);
          await apiClient.markVoiceConfirmed().catch(() => {});
          savedSummary = `Contribution saved (${qty} ${payload.unit}) on ${ord?.orderCode || draftOrderId} — awaiting confirmation.`;
        }
      } else if (activeDraft.intent === 'record_payment') {
        const amt = Number(draftAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
          setAssistantState('Waiting for Confirmation');
          setErrorMessage('Please enter a valid positive payment amount.');
          return;
        }
        const settlement = workspace.settlements.find(
          (s) => s.orderId === draftOrderId && s.memberId === draftMemberId
        );
        if (!settlement) {
          setAssistantState('Waiting for Confirmation');
          setErrorMessage(
            `No approved settlement row found for this member on ${ord?.orderCode || draftOrderId}.`
          );
          return;
        }
        const payload = {
          orderId: draftOrderId,
          settlementId: settlement.id,
          memberId: draftMemberId,
          amount: amt,
          method: draftPaymentMethod,
          reference: draftRef || `UPI-${Date.now().toString().slice(-6)}`,
          idempotencyKey: key,
        };
        if (isOffline) {
          const next = apiClient.queueOfflineMutation({
            endpoint: '/api/payments',
            method: 'POST',
            body: payload,
            label: `Payment ₹${amt} to ${settlement.memberName}`,
          });
          setOutbox(next);
          savedSummary = `Queued offline: Payment ₹${amt} to ${settlement.memberName}.`;
        } else {
          await apiClient.recordPayment(payload);
          await apiClient.markVoiceConfirmed().catch(() => {});
          savedSummary = `Payment recorded: ₹${amt} (${draftPaymentMethod.toUpperCase()}) to ${settlement.memberName} on ${ord?.orderCode || draftOrderId}.`;
        }
      } else if (activeDraft.intent === 'create_order') {
        const qty = Number(draftQty);
        const val = Number(draftAgreedValue);
        if (!draftProductName.trim() || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(val) || val <= 0) {
          setAssistantState('Waiting for Confirmation');
          setErrorMessage('Product name, positive quantity, and positive agreed value are required.');
          return;
        }
        const payload = {
          productName: draftProductName.trim(),
          requiredQuantity: qty,
          unit: draftUnit || 'packets',
          agreedOrderValue: val,
          idempotencyKey: key,
        };
        const created: any = await apiClient.createOrder(payload);
        await apiClient.markVoiceConfirmed().catch(() => {});
        savedSummary = `Collective Order ${created.orderCode || ''} created (${qty} ${payload.unit}, Agreed ₹${val}).`;
      } else if (
        activeDraft.intent === 'dispute_contribution' ||
        activeDraft.intent === 'confirm_contribution'
      ) {
        if (!activeDraft.contributionId) {
          setAssistantState('Error');
          setErrorMessage('Target contribution ID missing.');
          return;
        }
        const responseType =
          activeDraft.intent === 'confirm_contribution' ? 'confirmed' : 'correction_requested';
        await apiClient.confirmContribution(activeDraft.contributionId, {
          response: responseType,
          proposedCorrection:
            responseType === 'confirmed'
              ? undefined
              : draftCorrectionText || `${draftQty} ${draftUnit}`,
        });
        await apiClient.markVoiceConfirmed().catch(() => {});
        savedSummary =
          responseType === 'confirmed'
            ? `Contribution confirmed on ${ord?.orderCode || draftOrderId}.`
            : `Correction/dispute request submitted (${draftCorrectionText || `${draftQty} ${draftUnit}`}); original entry preserved in audit history.`;
      }

      setActiveDraft(null);
      setConversationContext((prev) => ({ ...prev, pendingDraft: null }));
      setStatusMessage(savedSummary);
      setAssistantState('Completed');
      setMessages((prev) => [
        ...prev,
        {
          id: `a_saved_${Date.now()}`,
          sender: 'assistant',
          text: savedSummary,
          timestamp: formatClockTime(),
          actionSavedSummary: savedSummary,
        },
      ]);
      speakTextIfEnabled(savedSummary);
      if (!isOffline) {
        if (session.authMode === 'firebase_google' && auth.currentUser) {
          persistVoiceSessionToFirestore({
            language,
            provider: providerInfo?.activeProvider || 'Voice Assistant',
            transcript: lastUtterance || savedSummary,
            intent: activeDraft.intent,
            confirmed: true,
          }).catch(() => {});
          persistNotificationToFirestore({
            title: 'Voice Action Confirmed',
            message: savedSummary,
          }).catch(() => {});
        }
        await onRefresh();
      }
    } catch (err: any) {
      setAssistantState('Error');
      setErrorMessage(err?.message || 'Unable to save confirmed entry.');
    }
  };

  const handleManualSync = async () => {
    if (simulateOffline) {
      setErrorMessage('Disable Offline Mode to synchronise pending entries.');
      return;
    }
    const res = await apiClient.flushOfflineOutbox();
    setOutbox(apiClient.getOfflineOutbox());
    setStatusMessage(`Synchronised ${res.synced} entry(s). Remaining: ${res.remaining}.`);
    await onRefresh();
  };

  const stateBadgeStyle: Record<AssistantState, string> = {
    Ready: 'bg-slate-100 text-slate-700 border-slate-200',
    Listening: 'bg-rose-100 text-rose-800 border-rose-300',
    Processing: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    'Waiting for Confirmation': 'bg-amber-100 text-amber-900 border-amber-300',
    Saving: 'bg-blue-100 text-blue-800 border-blue-300',
    Completed: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    Error: 'bg-rose-100 text-rose-900 border-rose-300',
  };

  const roleSamples = ROLE_SAMPLE_PHRASES[session.role] || ROLE_SAMPLE_PHRASES.member;

  const renderCoreBody = (isPage: boolean) => (
    <div className={isPage ? 'grid grid-cols-1 gap-6 lg:grid-cols-12' : 'space-y-5'}>
      {/* Left/Top: Mic Stage, Status, Audio Controls & Role Sample Phrases */}
      <div className={isPage ? 'lg:col-span-4 space-y-5' : 'space-y-4'}>
        <div className="rounded-2xl border border-purple-300/80 bg-gradient-to-br from-purple-100/80 via-indigo-50/85 to-cyan-50/85 p-6 text-center shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold ${stateBadgeStyle[assistantState]}`}
            >
              {assistantState === 'Listening' && (
                <span className="h-2 w-2 rounded-full bg-rose-600 animate-ping" />
              )}
              State: {assistantState}
            </span>
          </div>

          <div className="relative inline-flex items-center justify-center my-2">
            {assistantState === 'Listening' && (
              <span className="animate-voice-ring absolute h-24 w-24 rounded-full bg-fuchsia-400/55" />
            )}
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={assistantState === 'Listening' ? 'Stop listening' : 'Start speaking'}
              className={`relative z-10 inline-flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl transition-transform hover:scale-105 ${
                assistantState === 'Listening'
                  ? 'bg-gradient-to-br from-rose-600 to-orange-500'
                  : 'bg-gradient-to-br from-purple-700 via-fuchsia-600 to-cyan-500'
              }`}
            >
              {assistantState === 'Listening' ? (
                <MicOff className="h-8 w-8" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>

          <p className="mt-3 text-sm sm:text-base font-bold text-slate-900">
            {assistantState === 'Listening'
              ? 'Listening... Speak clearly in Hindi, Marathi, or Hinglish'
              : assistantState === 'Processing'
              ? 'Understanding intent & querying authorised ledger...'
              : 'Tap microphone or type a message below'}
          </p>

          {/* Dedicated Audio & Listening Control Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {assistantState === 'Listening' && (
              <button
                type="button"
                onClick={handleStopListening}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 shadow-xs"
              >
                <Square className="h-3.5 w-3.5" /> Stop Listening
              </button>
            )}

            <button
              type="button"
              disabled={!latestAssistantText}
              onClick={() => speakTextIfEnabled(latestAssistantText, true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50 disabled:opacity-45 shadow-xs"
            >
              <Play className="h-3.5 w-3.5 text-indigo-600" /> Play Response
            </button>

            {audioPlaybackState === 'playing' ? (
              <button
                type="button"
                onClick={() => {
                  if (pauseAudioPlayback()) setAudioPlaybackState('paused');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Pause className="h-3.5 w-3.5" /> Pause Audio
              </button>
            ) : audioPlaybackState === 'paused' ? (
              <button
                type="button"
                onClick={() => {
                  if (resumeAudioPlayback()) setAudioPlaybackState('playing');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                <Play className="h-3.5 w-3.5" /> Resume Audio
              </button>
            ) : null}

            {audioPlaybackState !== 'idle' && (
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setAudioPlaybackState('idle');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                <Square className="h-3.5 w-3.5" /> Stop Audio
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (autoSpeak) {
                  stopAllAudio();
                  setAudioPlaybackState('idle');
                }
                setAutoSpeak(!autoSpeak);
              }}
              aria-label="Toggle auto-speak audio output"
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                autoSpeak
                  ? 'border-purple-300 bg-white text-purple-900'
                  : 'border-slate-300 bg-slate-200 text-slate-700'
              }`}
            >
              {autoSpeak ? (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-purple-700" /> Auto-Speak On
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" /> Muted
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-xs font-medium text-purple-950/80">
            All financial entries require your explicit confirmation before saving.
          </p>
        </div>

        {/* Provider Capabilities Truth Panel */}
        {providerInfo && (
          <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-white to-cyan-50/70 p-4 text-xs space-y-1.5 shadow-xs">
            <p className="font-bold text-cyan-950 text-sm">Speech &amp; AI Services</p>
            <div className="flex justify-between gap-2 text-slate-700">
              <span>BHASHINI Pipeline:</span>
              <span className={providerInfo.bhashiniConfigured ? 'font-bold text-emerald-700' : 'text-slate-500'}>
                {providerInfo.bhashiniConfigured ? 'Connected' : 'Not Configured'}
              </span>
            </div>
            <div className="flex justify-between gap-2 text-slate-700">
              <span>Google Speech STT:</span>
              <span className={providerInfo.googleSpeechConfigured ? 'font-bold text-emerald-700' : 'text-slate-500'}>
                {providerInfo.googleSpeechConfigured ? 'Connected' : 'Not Configured'}
              </span>
            </div>
            <div className="flex justify-between gap-2 text-slate-700">
              <span>Gemini AI Engine:</span>
              <span className={providerInfo.geminiAvailable ? 'font-bold text-emerald-700' : 'text-slate-500'}>
                {providerInfo.geminiAvailable ? 'Connected' : 'Deterministic NLU Active'}
              </span>
            </div>
            <div className="pt-1 border-t border-cyan-100 text-[11px] text-slate-600">
              STT: {providerInfo.activeSttProvider}
            </div>
          </div>
        )}

        {/* Role-Specific Sample Prompts */}
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/60 p-4 sm:p-5 shadow-xs">
          <p className="text-sm font-bold text-indigo-950 mb-3">
            Quick Prompts ({ROLE_DISPLAY_LABEL[session.role]})
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {roleSamples.map((s, idx) => {
              const chipThemes = [
                'border-purple-200 bg-purple-50/80 text-purple-950 hover:bg-purple-100',
                'border-blue-200 bg-blue-50/80 text-blue-950 hover:bg-blue-100',
                'border-teal-200 bg-teal-50/80 text-teal-950 hover:bg-teal-100',
                'border-amber-200 bg-amber-50/80 text-amber-950 hover:bg-amber-100',
              ];
              return (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setLanguage(s.lang);
                    handleSendUtterance(s.text);
                  }}
                  className={`min-h-[40px] rounded-xl border px-3 py-2 text-left text-xs sm:text-sm font-semibold transition-colors ${chipThemes[idx % chipThemes.length]}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right/Bottom: Multi-Turn Conversation Thread, Draft Confirmation, Input & Outbox */}
      <div className={isPage ? 'lg:col-span-8 space-y-5' : 'space-y-4'}>
        {/* Conversation Area */}
        <div className="rounded-2xl border border-purple-200 bg-white flex flex-col overflow-hidden shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 bg-gradient-to-r from-purple-50 via-indigo-50 to-cyan-50 px-5 py-3.5">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Conversation History
              </h3>
              <p className="text-xs font-medium text-indigo-700">
                {conversationContext.lastOrderCode
                  ? `Active order context: ${conversationContext.lastOrderCode}`
                  : 'Context-aware · Supports Hindi, Marathi, Hinglish & English'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {lastUtterance && (
                <button
                  type="button"
                  onClick={() => handleSendUtterance(lastUtterance)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Retry
                </button>
              )}
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearConversation}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Clear Conversation
                </button>
              )}
            </div>
          </div>

          <div className={`${isPage ? 'max-h-[420px]' : 'max-h-[300px]'} min-h-[200px] overflow-y-auto p-5 space-y-4 bg-gradient-to-b from-slate-50/70 to-indigo-50/30`}>
            {messages.length === 0 ? (
              <div className="text-center py-8 text-slate-600">
                <p className="text-sm font-bold text-purple-950">
                  Ready for {ROLE_DISPLAY_LABEL[session.role]} Voice Queries &amp; Entries
                </p>
                <p className="mt-1 text-xs sm:text-sm max-w-md mx-auto">
                  Ask about orders, discrepancies, receipts, production counts, or record an entry with mandatory confirmation.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                      msg.sender === 'user'
                        ? 'bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 text-white'
                        : msg.response && !msg.response.authorized
                        ? 'border border-rose-300 bg-gradient-to-br from-rose-50 to-orange-50 text-rose-950'
                        : msg.actionSavedSummary
                        ? 'border border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-950'
                        : 'border border-indigo-200 bg-white text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wide ${
                          msg.sender === 'user' ? 'text-cyan-200' : 'text-purple-700'
                        }`}
                      >
                        {msg.sender === 'user'
                          ? `${session.displayName}`
                          : `Assistant${msg.response?.intent ? ` · ${msg.response.intent.replace(/_/g, ' ')}` : ''}`}
                      </span>
                      <span
                        className={`text-[11px] font-mono ${
                          msg.sender === 'user' ? 'text-purple-200' : 'text-slate-400'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                    </div>

                    {msg.response && !msg.response.authorized && (
                      <div className="flex items-center gap-1.5 text-rose-800 font-bold text-xs mb-1">
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span>Authorisation Blocked</span>
                      </div>
                    )}

                    <p className="whitespace-pre-line">{msg.text}</p>

                    {/* Structured Extracted Summary Chips */}
                    {msg.response?.extracted &&
                      Object.values(msg.response.extracted).some((v) => v !== null && v !== undefined) && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 pt-2 border-t border-slate-200/70">
                          {msg.response.extracted.orderCode && (
                            <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-900">
                              Order: {msg.response.extracted.orderCode}
                            </span>
                          )}
                          {msg.response.extracted.memberName && (
                            <span className="rounded-md bg-teal-100 px-2 py-0.5 text-xs font-bold text-teal-900">
                              Member: {msg.response.extracted.memberName}
                            </span>
                          )}
                          {msg.response.extracted.amount != null && (
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-mono font-bold text-emerald-900">
                              ₹{msg.response.extracted.amount}
                            </span>
                          )}
                          {msg.response.extracted.quantity != null && (
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-mono font-bold text-amber-950">
                              {msg.response.extracted.quantity} {msg.response.extracted.unit || 'units'}
                            </span>
                          )}
                          {msg.response.extracted.category && (
                            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-900 capitalize">
                              {msg.response.extracted.category.replace('_', ' ')}
                            </span>
                          )}
                        </div>
                      )}

                    {/* Message Action Row */}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {msg.sender === 'user' ? (
                        <button
                          type="button"
                          onClick={() => setInputText(msg.text)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-200 hover:text-white underline"
                        >
                          <Edit3 className="h-3 w-3" /> Edit Transcription
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => speakTextIfEnabled(msg.text, true)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:text-indigo-900"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> Play Response
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
        </div>

        {errorMessage && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-sm font-medium text-rose-900">
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusMessage && (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Mandatory Explicit Confirmation Panel (Never Auto-Saves) */}
        {activeDraft && (
          <div className="rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-orange-50/70 to-yellow-50 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-base font-bold text-amber-950">
                  Confirm Action Before Saving · {activeDraft.intent.replace(/_/g, ' ')}
                </h4>
                <p className="text-xs font-medium text-amber-900/80 mt-0.5">
                  Review or edit extracted details below. Nothing is saved until you click Confirm &amp; Save.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingDraft(!isEditingDraft)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-50"
              >
                <Edit3 className="h-3.5 w-3.5" /> {isEditingDraft ? 'Done Editing' : 'Edit Details'}
              </button>
            </div>

            {activeDraft.intent === 'create_order' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    value={draftProductName}
                    onChange={(e) => setDraftProductName(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Quantity ({draftUnit})
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={draftQty}
                    onChange={(e) => setDraftQty(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Agreed Value (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={draftAgreedValue}
                    onChange={(e) => setDraftAgreedValue(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Order</label>
                  <select
                    value={draftOrderId}
                    onChange={(e) => setDraftOrderId(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                  >
                    {workspace.orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderCode} · {o.productName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Member</label>
                  <select
                    value={draftMemberId}
                    disabled={session.role === 'member'}
                    onChange={(e) => setDraftMemberId(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    {workspace.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(activeDraft.intent === 'record_expense' || activeDraft.intent === 'record_payment') && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Confirmed Amount (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={draftAmount}
                        onChange={(e) => setDraftAmount(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>
                    {activeDraft.intent === 'record_expense' ? (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Expense Category
                        </label>
                        <select
                          value={draftCategory}
                          onChange={(e) => setDraftCategory(e.target.value as any)}
                          className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="raw_materials">Raw Materials</option>
                          <option value="packaging">Packaging</option>
                          <option value="transportation">Transportation</option>
                          <option value="other_approved">Other Approved</option>
                        </select>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Payment Method &amp; Reference
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={draftPaymentMethod}
                            onChange={(e) => setDraftPaymentMethod(e.target.value as any)}
                            className="min-h-[42px] rounded-xl border border-amber-300 bg-white px-2.5 py-2 text-sm"
                          >
                            <option value="upi">UPI</option>
                            <option value="bank_transfer">Bank</option>
                            <option value="cash">Cash</option>
                          </select>
                          <input
                            type="text"
                            value={draftRef}
                            onChange={(e) => setDraftRef(e.target.value)}
                            placeholder="Ref #"
                            className="flex-1 min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}

                {activeDraft.intent === 'record_contribution' && (
                  <>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Confirmed Quantity
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={draftQty}
                        onChange={(e) => setDraftQty(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Unit</label>
                      <input
                        type="text"
                        value={draftUnit}
                        onChange={(e) => setDraftUnit(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                {activeDraft.intent === 'dispute_contribution' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Proposed Correction (Original record remains preserved)
                    </label>
                    <input
                      type="text"
                      value={draftCorrectionText}
                      onChange={(e) => setDraftCorrectionText(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleCancelDraft}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50"
              >
                Cancel Action
              </button>
              <button
                type="button"
                disabled={assistantState === 'Saving'}
                onClick={handleConfirmAndSave}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 py-2.5 text-sm font-bold text-white hover:brightness-105 disabled:opacity-50 shadow-sm"
              >
                {assistantState === 'Saving' ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        )}

        {/* Text Input & Send Bar */}
        <div className="rounded-2xl border border-purple-200 bg-gradient-to-br from-white to-purple-50/50 p-4 sm:p-5 space-y-2.5 shadow-xs">
          <label className="block text-sm font-bold text-purple-950">
            Voice Transcription / Text Input (Editable before sending)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendUtterance();
                }
              }}
              placeholder="Boliye ya type karein (Hindi, Marathi, Hinglish, English)..."
              className="flex-1 rounded-xl border border-purple-200 bg-white px-4 py-2.5 text-[15px] text-slate-900 focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
            <button
              type="button"
              disabled={assistantState === 'Processing'}
              onClick={() => handleSendUtterance()}
              aria-label="Send message to Voice Assistant"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 px-5 py-3 text-sm font-bold text-white hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0 shadow-sm"
            >
              {assistantState === 'Processing' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{assistantState === 'Processing' ? 'Processing...' : 'Send'}</span>
            </button>
          </div>
        </div>

        {/* Offline Outbox */}
        {outbox.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-amber-950">
                Pending Offline Sync ({outbox.length})
              </span>
              <button
                type="button"
                onClick={handleManualSync}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-4 w-4" /> Sync Now
              </button>
            </div>
            <ul className="space-y-1 text-sm text-amber-900">
              {outbox.map((item) => (
                <li key={item.id}>• {item.label}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );

  const renderHeaderControls = (compact = false) => (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="flex items-center gap-1 rounded-xl bg-white/15 p-1">
        {(
          [
            { id: 'hi-IN', label: 'हिंदी' },
            { id: 'mr-IN', label: 'मराठी' },
            { id: 'hinglish', label: 'Hinglish' },
            { id: 'en-IN', label: 'English' },
          ] as const
        ).map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setLanguage(l.id)}
            className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
              language === l.id
                ? 'bg-gradient-to-r from-cyan-300 to-amber-300 text-slate-950 shadow-xs'
                : 'text-purple-100 hover:bg-white/15'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setSimulateOffline(!simulateOffline)}
        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-bold whitespace-nowrap ${
          simulateOffline
            ? 'bg-amber-400 text-slate-950'
            : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {simulateOffline ? (
          <>
            <WifiOff className="h-4 w-4" /> {compact ? 'Offline' : 'Offline Mode'}
          </>
        ) : (
          <>
            <Wifi className="h-4 w-4" /> Online
          </>
        )}
      </button>
    </div>
  );

  if (variant === 'page') {
    return (
      <div className="space-y-6 animate-fade-slide">
        <div className="relative overflow-hidden rounded-2xl bg-slate-900 min-h-[172px] shadow-md">
          <img
            src={APP_PHOTOS.voiceAssistant}
            alt="Indian woman producer speaking into smartphone"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#2E1065]/95 via-blue-900/85 via-fuchsia-800/75 to-cyan-800/70" />
          <div className="relative z-10 flex flex-col justify-between gap-4 p-6 sm:p-7 lg:flex-row lg:items-center text-white">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-cyan-200">
                <span className="rounded-md bg-white/20 px-2.5 py-0.5 font-bold text-white">
                  Role: {ROLE_DISPLAY_LABEL[session.role]}
                </span>
                <span>·</span>
                <span>{currentGroup}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold">
                HisaabSaathi Voice Assistant
              </h2>
              <p className="text-xs sm:text-sm text-purple-100">
                {providerInfo ? providerInfo.activeProvider : 'Checking speech & AI provider...'}
              </p>
            </div>

            {renderHeaderControls(false)}
          </div>
        </div>

        {renderCoreBody(true)}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => onToggleOpen(!isOpen)}
        aria-label="Open HisaabSaathi Voice Assistant"
        className="fixed bottom-6 right-6 z-40 inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-gradient-to-r from-purple-700 via-fuchsia-600 to-cyan-600 px-6 py-3 text-sm sm:text-base font-bold text-white shadow-xl hover:brightness-105 transition-transform active:scale-95 whitespace-nowrap"
      >
        <Mic className="h-5 w-5 shrink-0" />
        <span>Voice Assistant</span>
        {outbox.length > 0 && (
          <span className="ml-1 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold text-slate-950">
            {outbox.length} Pending
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-2xl flex-col bg-gradient-to-b from-white to-purple-50/40 shadow-2xl">
            <div className="relative overflow-hidden bg-slate-900 px-6 py-5 text-white">
              <img
                src={APP_PHOTOS.voiceAssistant}
                alt="Indian woman producer speaking into smartphone"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#2E1065]/95 via-blue-900/85 via-fuchsia-800/75 to-cyan-800/70" />
              <div className="relative z-10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-200 mb-1">
                      <span className="rounded bg-white/20 px-2 py-0.5 font-bold text-white">
                        {ROLE_DISPLAY_LABEL[session.role]}
                      </span>
                      <span>{currentGroup}</span>
                    </div>
                    <h2 className="font-display text-xl font-bold">
                      HisaabSaathi Voice Assistant
                    </h2>
                    <p className="text-xs text-purple-100 mt-0.5">
                      {providerInfo ? providerInfo.activeProvider : 'Checking speech provider...'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleOpen(false)}
                    aria-label="Close voice assistant"
                    className="rounded-lg p-2 text-purple-100 hover:bg-white/15"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-3">{renderHeaderControls(true)}</div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">{renderCoreBody(false)}</div>
          </div>
        </div>
      )}
    </>
  );
};
