import { GoogleGenAI, Type } from '@google/genai';
import { calculateDeterministicSettlement } from '../src/reconciliation/engine.ts';
import {
  AuthSession,
  CollectiveOrder,
  GroupMember,
  HisaabWorkspaceState,
  VoiceActionDraft,
  VoiceConversationContext,
  VoiceConverseResponse,
  VoiceIntent,
  VoiceLanguage,
  VoiceProviderStatus,
} from '../src/types/hisaab.ts';

function hasConfiguredKey(value?: string): value is string {
  const trimmed = String(value || '').trim();
  return Boolean(
    trimmed &&
      !trimmed.startsWith('MY_') &&
      !trimmed.toLowerCase().startsWith('your_')
  );
}

export function getVoiceProviderStatus(ai: GoogleGenAI | null): VoiceProviderStatus {
  const bhashiniConfigured = Boolean(
    hasConfiguredKey(process.env.BHASHINI_API_KEY) &&
      hasConfiguredKey(process.env.BHASHINI_USER_ID) &&
      hasConfiguredKey(process.env.BHASHINI_PIPELINE_ID)
  );
  const googleSpeechConfigured = hasConfiguredKey(process.env.GOOGLE_SPEECH_API_KEY);
  const geminiAvailable = Boolean(ai);

  const activeSttProvider = bhashiniConfigured
    ? 'BHASHINI ASR Pipeline'
    : googleSpeechConfigured
    ? 'Google Cloud Speech-to-Text'
    : geminiAvailable
    ? 'Web Speech API + Gemini Audio Transcription'
    : 'Browser Web Speech API (Manual Edit Fallback)';

  const activeTtsProvider = geminiAvailable
    ? 'Gemini TTS (gemini-3.8-flash-lite-tts) + Browser SpeechSynthesis'
    : 'Browser SpeechSynthesis';

  const activeParserProvider = geminiAvailable
    ? 'Gemini 4 Hydrogen + Deterministic Guardrails'
    : 'Deterministic Multilingual NLU';

  const activeProvider = bhashiniConfigured
    ? 'BHASHINI Speech Pipeline'
    : googleSpeechConfigured
    ? 'Google Cloud Speech-to-Text + Deterministic Parser'
    : geminiAvailable
    ? 'Web Speech API + Gemini AI (BHASHINI keys not configured)'
    : 'Browser Web Speech API + Deterministic Multilingual NLU (BHASHINI & Gemini not configured)';

  return {
    bhashiniConfigured,
    googleSpeechConfigured,
    geminiAvailable,
    serverSttConfigured: bhashiniConfigured || googleSpeechConfigured || geminiAvailable,
    activeSttProvider,
    activeTtsProvider,
    activeParserProvider,
    activeProvider,
    supportedLanguages: ['hi-IN', 'mr-IN', 'hinglish', 'en-IN'],
  };
}

function normalizeDigits(input: string): string {
  const devanagari = '०१२३४५६७८९';
  return input.replace(/[०-९]/g, (ch) => String(devanagari.indexOf(ch)));
}

const NUMBER_WORDS: Record<string, number> = {
  // 0-19
  zero: 0,
  shunya: 0,
  ek: 1,
  one: 1,
  एक: 1,
  do: 2,
  don: 2,
  two: 2,
  दो: 2,
  दोन: 2,
  teen: 3,
  tin: 3,
  three: 3,
  तीन: 3,
  char: 4,
  chaar: 4,
  four: 4,
  चार: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  पांच: 5,
  पाच: 5,
  chhah: 6,
  chhe: 6,
  saha: 6,
  six: 6,
  छह: 6,
  सहा: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  सात: 7,
  aath: 8,
  ath: 8,
  eight: 8,
  आठ: 8,
  nau: 9,
  nav: 9,
  nine: 9,
  नौ: 9,
  नऊ: 9,
  das: 10,
  daha: 10,
  ten: 10,
  दस: 10,
  दहा: 10,
  gyarah: 11,
  akra: 11,
  eleven: 11,
  barah: 12,
  bara: 12,
  twelve: 12,
  terah: 13,
  tera: 13,
  thirteen: 13,
  chaudah: 14,
  chauda: 14,
  fourteen: 14,
  pandrah: 15,
  pandhra: 15,
  fifteen: 15,
  पंद्रह: 15,
  पंधरा: 15,
  solah: 16,
  sola: 16,
  sixteen: 16,
  satrah: 17,
  satra: 17,
  seventeen: 17,
  atharah: 18,
  athra: 18,
  eighteen: 18,
  unnis: 19,
  ekonis: 19,
  nineteen: 19,
  // Tens
  bees: 20,
  vis: 20,
  twenty: 20,
  बीस: 20,
  वीस: 20,
  pachees: 25,
  pachis: 25,
  pachvis: 25,
  पच्चीस: 25,
  पंचवीस: 25,
  tees: 30,
  tis: 30,
  thirty: 30,
  तीस: 30,
  chalis: 40,
  chalees: 40,
  chalisacha: 40,
  forty: 40,
  चालीस: 40,
  चाळीस: 40,
  pachas: 50,
  pachaas: 50,
  pannas: 50,
  fifty: 50,
  पचास: 50,
  पन्नास: 50,
  saath: 60,
  sath: 60,
  sixty: 60,
  साठ: 60,
  sattar: 70,
  sattaracha: 70,
  seventy: 70,
  सत्तर: 70,
  assi: 80,
  asshi: 80,
  aishi: 80,
  eighty: 80,
  अस्सी: 80,
  ऐंशी: 80,
  nabbe: 90,
  navvad: 90,
  ninety: 90,
  नब्बे: 90,
  नव्वद: 90,
  // Special compounds
  dedh: 1.5,
  dhai: 2.5,
  adich: 2.5,
  पाचशे: 500,
  पन्नासशे: 5000,
  दोनशे: 200,
  तीनशे: 300,
  चारशे: 400,
  शंभर: 100,
};

const MULTIPLIERS: Record<string, number> = {
  sau: 100,
  sow: 100,
  so: 100,
  shatak: 100,
  she: 100,
  hundred: 100,
  सौ: 100,
  शे: 100,
  hazaar: 1000,
  hajar: 1000,
  thousand: 1000,
  हजार: 1000,
  हज़ार: 1000,
  lakh: 100000,
  lac: 100000,
  लाख: 100000,
};

export function extractSpokenNumbers(rawTranscript: string): number[] {
  const normalized = normalizeDigits(rawTranscript)
    // Strip order codes (HS-024, HS 024, HS024) and payment refs (UPI-123, NEFT-456, CHIT-209)
    .replace(/\bhs[-\s]?\d+\b/gi, ' ')
    .replace(/\b(upi|neft|rtgs|imps|chit|ref|id)[-\s:#]*\d[\w-]*\b/gi, ' ')
    // Remove commas inside formatted numbers like 2,000 -> 2000
    .replace(/(\d),(\d{2,3})/g, '$1$2');

  const results: number[] = [];

  // 1. Numeric digits first (preserving left-to-right positions)
  const digitMatches = [...normalized.matchAll(/\d+(\.\d+)?/g)];
  for (const m of digitMatches) {
    const val = Number(m[0]);
    if (Number.isFinite(val)) results.push(val);
  }

  // 2. Spoken word numbers if any word tokens map to numbers
  const cleanedWords = normalized
    .toLowerCase()
    .replace(/[₹,.?!:;()"']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let current = 0;
  let total = 0;
  let inNumberPhrase = false;

  const flushPhrase = () => {
    if (inNumberPhrase) {
      const val = total + current;
      if (val > 0 && !results.includes(val)) {
        results.push(val);
      }
    }
    current = 0;
    total = 0;
    inNumberPhrase = false;
  };

  for (const token of cleanedWords) {
    if (token in NUMBER_WORDS) {
      const wVal = NUMBER_WORDS[token];
      // Single fused Marathi word like पाचशे (500)
      if (wVal >= 100) {
        total += wVal;
        inNumberPhrase = true;
      } else {
        current += wVal;
        inNumberPhrase = true;
      }
      continue;
    }
    if (token in MULTIPLIERS) {
      const mult = MULTIPLIERS[token];
      if (!inNumberPhrase && current === 0 && total === 0) {
        current = 1;
      }
      if (mult >= 1000) {
        total += (current || 1) * mult;
        current = 0;
      } else {
        current = (current || 1) * mult;
      }
      inNumberPhrase = true;
      continue;
    }
    flushPhrase();
  }
  flushPhrase();

  return results;
}

const MEMBER_ALIASES: Record<string, string[]> = {
  Priya: ['priya', 'प्रिया'],
  Neha: ['neha', 'नेहा'],
  Asha: ['asha', 'आशा'],
  Meena: ['meena', 'mina', 'मीना'],
  Kavita: ['kavita', 'कविता'],
};

function findMemberInText(text: string, members: GroupMember[]): GroupMember | undefined {
  const lower = text.toLowerCase();
  for (const m of members) {
    if (lower.includes(m.name.toLowerCase())) return m;
    const aliases = MEMBER_ALIASES[m.name] || [];
    if (aliases.some((a) => lower.includes(a))) return m;
  }
  return undefined;
}

function findOrderInText(text: string, orders: CollectiveOrder[]): CollectiveOrder | undefined {
  const lower = normalizeDigits(text).toLowerCase();
  for (const o of orders) {
    const code = o.orderCode.toLowerCase();
    const compact = code.replace(/[-\s]/g, '');
    const spaced = code.replace('-', ' ');
    if (lower.includes(code) || lower.includes(compact) || lower.includes(spaced)) {
      return o;
    }
  }
  return undefined;
}

function hasOrderBackReference(text: string): boolean {
  const lower = text.toLowerCase();
  return [
    'ismein',
    'isme',
    'is order',
    'yahi order',
    'same order',
    'this order',
    'ya order',
    'tyat',
    'इसमें',
    'इस ऑर्डर',
    'या ऑर्डर',
    'त्यात',
  ].some((kw) => lower.includes(kw));
}

function extractCategory(text: string): VoiceActionDraft['category'] | undefined {
  const lower = text.toLowerCase();
  if (
    ['pack', 'packaging', 'dibba', 'box', 'pouch', 'jar', 'sticker', 'label', 'पॅकेजिंग', 'पैकेजिंग'].some(
      (k) => lower.includes(k)
    )
  ) {
    return 'packaging';
  }
  if (
    ['transport', 'auto', 'tempo', 'rickshaw', 'van', 'bhada', 'kiraya', 'गाडी', 'भाडे', 'परिवहन'].some(
      (k) => lower.includes(k)
    )
  ) {
    return 'transportation';
  }
  if (
    ['raw', 'haldi', 'turmeric', 'masala', 'spice', 'mango', 'oil', 'cotton', 'fabric', 'kapda', 'कच्चा माल'].some(
      (k) => lower.includes(k)
    )
  ) {
    return 'raw_materials';
  }
  if (['mill', 'grinding', 'other', 'label printing', 'fssai'].some((k) => lower.includes(k))) {
    return 'other_approved';
  }
  return undefined;
}

function extractUnit(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (lower.includes('packet') || lower.includes('पॅकेट') || lower.includes('पैकेट')) return 'packets';
  if (lower.includes('box') || lower.includes('बॉक्स')) return 'boxes';
  if (lower.includes('jar') || lower.includes('जार')) return 'jars';
  if (lower.includes('pouch') || lower.includes('पाउच')) return 'pouches';
  if (lower.includes('kg') || lower.includes('kilo') || lower.includes('किलो')) return 'kg';
  return undefined;
}

function extractPaymentMethod(text: string): 'upi' | 'cash' | 'bank_transfer' | undefined {
  const lower = text.toLowerCase();
  if (['upi', 'gpay', 'phonepe', 'paytm', 'यूपीआई'].some((k) => lower.includes(k))) return 'upi';
  if (['bank', 'neft', 'rtgs', 'imps', 'बैंक'].some((k) => lower.includes(k))) return 'bank_transfer';
  if (['cash', 'nakad', 'रोख', 'नकद'].some((k) => lower.includes(k))) return 'cash';
  return undefined;
}

function extractTransactionRef(text: string): string | undefined {
  const match = text.match(/\b((?:upi|neft|rtgs|imps|chit|ref)[-\s:#]*[a-z0-9-]{3,})\b/i);
  return match ? match[1].toUpperCase().replace(/\s+/g, '-') : undefined;
}

function localizeText(
  lang: VoiceLanguage,
  texts: { hi: string; mr: string; hinglish: string; en: string }
): string {
  if (lang === 'mr-IN') return texts.mr;
  if (lang === 'en-IN') return texts.en;
  if (lang === 'hinglish') return texts.hinglish;
  return texts.hi;
}

export function buildPublicDemoParse(
  transcript: string,
  language: VoiceLanguage,
  members: GroupMember[],
  orders: CollectiveOrder[]
) {
  const clean = transcript.trim();
  const numbers = extractSpokenNumbers(clean);
  const amountOrQty = numbers.length > 0 ? numbers[numbers.length - 1] : null;
  const matchedOrder = findOrderInText(clean, orders);
  const matchedMember = findMemberInText(clean, members);
  const category = extractCategory(clean);
  const unit = extractUnit(clean) || matchedOrder?.unit || 'boxes';
  const lower = clean.toLowerCase();

  if (clean.length < 4) {
    return {
      intent: 'unclear',
      confidence: 0.25,
      needsClarification: true,
      clarificationPrompt: localizeText(language, {
        hi: 'आवाज़ स्पष्ट नहीं आई। कृपया दोबारा बोलें।',
        mr: 'आवाज स्पष्ट आला नाही. कृपया पुन्हा सांगा.',
        hinglish: 'Awaaz saaf nahi tha. Kripya dobara bolein.',
        en: 'Speech was unclear. Please repeat clearly.',
      }),
      readbackConfirmation: '',
    };
  }

  if (['settlement', 'pending', 'hisab', 'hisaab', 'kitna payment', 'kitna milega'].some((k) => lower.includes(k))) {
    const orderCode = matchedOrder?.orderCode || null;
    if (!orderCode) {
      return {
        intent: 'explain_settlement',
        confidence: 0.72,
        needsClarification: true,
        clarificationPrompt: localizeText(language, {
          hi: 'किस ऑर्डर का हिसाब देखना है? जैसे HS-024 या HS-026।',
          mr: 'कोणत्या ऑर्डरचा हिशोब पाहायचा आहे? जसे HS-024 किंवा HS-026.',
          hinglish: 'Kis order ka hisaab dekhna hai? Jaise HS-024 ya HS-026.',
          en: 'Which order settlement would you like to check? For example HS-024.',
        }),
        readbackConfirmation: '',
      };
    }
    return {
      intent: 'explain_settlement',
      orderCode,
      memberName: matchedMember?.name || null,
      confidence: 0.88,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: `Fetching settlement breakdown for ${orderCode}.`,
    };
  }

  if (['kharch', 'expense', 'bill', 'spent', 'rupay', 'rupees', '₹', 'खर्च', 'bhada'].some((k) => lower.includes(k))) {
    if (!matchedOrder) {
      return {
        intent: 'record_expense',
        amount: amountOrQty,
        category: category || null,
        orderCode: null,
        confidence: 0.6,
        needsClarification: true,
        clarificationPrompt: localizeText(language, {
          hi: 'यह खर्च किस ऑर्डर के लिए था? कृपया ऑर्डर कोड (जैसे HS-024) बताएं।',
          mr: 'हा खर्च कोणत्या ऑर्डरसाठी होता? कृपया ऑर्डर कोड (जसे HS-024) सांगा.',
          hinglish: 'Yeh kharcha kis order ke liye tha? Kripya order code (jaise HS-024) batayein.',
          en: 'Which order is this expense for? Please mention the order code (e.g., HS-024).',
        }),
        readbackConfirmation: '',
      };
    }
    if (!amountOrQty || amountOrQty <= 0) {
      return {
        intent: 'record_expense',
        category: category || 'other_approved',
        orderCode: matchedOrder.orderCode,
        amount: null,
        confidence: 0.45,
        needsClarification: true,
        clarificationPrompt: localizeText(language, {
          hi: 'खर्च की सही राशि (₹) स्पष्ट सुनाई नहीं दी। कृपया राशि बताएं।',
          mr: 'खर्चाची नेमकी रक्कम (₹) स्पष्ट ऐकू आली नाही. कृपया रक्कम सांगा.',
          hinglish: 'Kharch ki sahi rashi (₹) saaf nahi sunai di. Kripya rashi batayein.',
          en: 'The exact ₹ amount was unclear. Please state the amount.',
        }),
        readbackConfirmation: '',
      };
    }
    const cat = category || 'other_approved';
    return {
      intent: 'record_expense',
      amount: amountOrQty,
      category: cat,
      orderCode: matchedOrder.orderCode,
      memberName: matchedMember?.name || null,
      confidence: 0.9,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: `Kya aap ₹${amountOrQty} ka ${cat.replace('_', ' ')} kharch Order ${matchedOrder.orderCode} mein darj karna chahte hain?`,
    };
  }

  if (['box', 'jar', 'pouch', 'packet', 'banaye', 'tayar', 'taiyar', 'contribution', 'तयार', 'बनाए'].some((k) => lower.includes(k))) {
    if (!matchedOrder) {
      return {
        intent: 'record_contribution',
        quantity: amountOrQty,
        unit,
        orderCode: null,
        memberName: matchedMember?.name || null,
        confidence: 0.65,
        needsClarification: true,
        clarificationPrompt: 'Yeh contribution kis order ke liye hai? Kripya order code batayein.',
        readbackConfirmation: '',
      };
    }
    if (!amountOrQty || amountOrQty <= 0) {
      return {
        intent: 'record_contribution',
        orderCode: matchedOrder.orderCode,
        memberName: matchedMember?.name || null,
        quantity: null,
        confidence: 0.45,
        needsClarification: true,
        clarificationPrompt: 'Kripya matra (quantity) saaf batayein, jaise "40 boxes".',
        readbackConfirmation: '',
      };
    }
    return {
      intent: 'record_contribution',
      quantity: amountOrQty,
      unit,
      orderCode: matchedOrder.orderCode,
      memberName: matchedMember?.name || null,
      confidence: 0.9,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: `Kya aap ${amountOrQty} ${unit} ka contribution${matchedMember ? ` (${matchedMember.name})` : ''} Order ${matchedOrder.orderCode} mein save karna chahte hain?`,
    };
  }

  return {
    intent: 'unclear',
    confidence: 0.3,
    needsClarification: true,
    clarificationPrompt: localizeText(language, {
      hi: 'कृपया बताएं कि क्या आप खर्च दर्ज करना चाहते हैं, योगदान जोड़ना चाहते हैं, या ऑर्डर का हिसाब पूछना चाहते हैं?',
      mr: 'कृपया सांगा तुम्हाला खर्च नोंदवायचा आहे, योगदान लिहायचे आहे, की ऑर्डरचा हिशोब पाहायचा आहे?',
      hinglish: 'Kripya batayein kya aap kharch darj karna chahte hain, contribution likhwana chahte hain, ya hisaab dekhna chahte hain?',
      en: 'Please clarify whether you want to record an expense, log a contribution, or check order details.',
    }),
    readbackConfirmation: '',
  };
}

function roleLabel(role: AuthSession['role']): string {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'treasurer':
      return 'Treasurer';
    case 'representative':
      return 'Group Representative';
    default:
      return 'Member';
  }
}

export async function processVoiceConversation(params: {
  transcript: string;
  language: VoiceLanguage;
  session: AuthSession;
  workspace: HisaabWorkspaceState;
  scopedWorkspace: HisaabWorkspaceState;
  context?: VoiceConversationContext;
  ai: GoogleGenAI | null;
}): Promise<VoiceConverseResponse> {
  const { transcript, language, session, workspace, scopedWorkspace, ai } = params;
  const prevContext: VoiceConversationContext = params.context || {};
  const providerStatus = getVoiceProviderStatus(ai);
  const cleanTranscript = normalizeDigits(transcript || '').trim();
  const lower = cleanTranscript.toLowerCase();

  // Handle very short / noisy utterances immediately
  if (!cleanTranscript || cleanTranscript.length < 3 || /^[^a-z0-9\u0900-\u097f]+$/i.test(cleanTranscript)) {
    const clarification = localizeText(language, {
      hi: 'आवाज़ स्पष्ट नहीं थी या बहुत छोटा संदेश था। कृपया साफ बोलें या नीचे लिखें।',
      mr: 'आवाज स्पष्ट नव्हता किंवा संदेश खूप छोटा होता. कृपया पुन्हा स्पष्ट सांगा.',
      hinglish: 'Awaaz saaf nahi thi ya bahut chhota sandesh tha. Kripya dobara saaf bolein.',
      en: 'Audio was unclear or too short. Please repeat clearly or type your request.',
    });
    return {
      intent: 'unclear',
      confidence: 0.2,
      needsClarification: true,
      clarificationPrompt: clarification,
      readbackConfirmation: '',
      spokenReply: clarification,
      requiresConfirmation: false,
      authorized: true,
      extracted: {},
      draft: prevContext.pendingDraft || null,
      context: prevContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  const numbers = extractSpokenNumbers(cleanTranscript);
  const explicitOrder = findOrderInText(cleanTranscript, scopedWorkspace.orders);
  const explicitUnscopedOrder = findOrderInText(cleanTranscript, workspace.orders);
  const explicitMember = findMemberInText(cleanTranscript, workspace.members);
  const explicitCategory = extractCategory(cleanTranscript);
  const explicitUnit = extractUnit(cleanTranscript);
  const explicitPaymentMethod = extractPaymentMethod(cleanTranscript);
  const explicitRef = extractTransactionRef(cleanTranscript);
  const usesBackRef = hasOrderBackReference(cleanTranscript);

  // Check if user is denying/correcting a value like "80 nahi, 70 packets"
  const correctionPattern = cleanTranscript.match(
    /(\d+)\s*(?:nahi|nahin|not|नहीं|नाही)[^0-9]{0,12}(\d+)/i
  );
  const correctedNumber = correctionPattern ? Number(correctionPattern[2]) : null;
  const primaryNumber =
    correctedNumber ?? (numbers.length > 0 ? numbers[numbers.length - 1] : undefined);

  // Use Gemini optionally for intent hinting when available (bounded by deterministic guardrails)
  let geminiHintIntent: VoiceIntent | null = null;
  let geminiProductName: string | undefined;
  if (ai) {
    try {
      const orderCodes = scopedWorkspace.orders.map((o) => o.orderCode).join(', ');
      const memberNames = workspace.members.map((m) => m.name).join(', ');
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Role: ${session.role}. Language: ${language}. Orders: ${orderCodes}. Members: ${memberNames}. Prior order context: ${prevContext.lastOrderCode || 'none'}. Pending draft: ${JSON.stringify(prevContext.pendingDraft || null)}. User utterance: "${cleanTranscript}"`,
        config: {
          systemInstruction:
            'Classify the HisaabSaathi user utterance into one exact intent and optionally extract productName if creating a new collective order. Never guess numbers or order codes.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intent: { type: Type.STRING },
              productName: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse(resp.text || '{}');
      if (parsed.intent) geminiHintIntent = parsed.intent as VoiceIntent;
      if (parsed.productName) geminiProductName = String(parsed.productName).trim();
    } catch {
      // Deterministic parser below remains authoritative
    }
  }

  // Deterministic intent classifier
  let intent: VoiceIntent = 'unclear';
  const pendingDraft = prevContext.pendingDraft || null;

  const isStatusQuery =
    ['voice service', 'bhashini', 'speech provider', 'connected hai', 'voice connected', 'mic connected', 'वॉइस सर्विस'].some(
      (k) => lower.includes(k)
    );
  const isGroupsQuery =
    ['producer group', 'groups registered', 'kitne group', 'kitne producer', 'गट', 'समूह'].some((k) =>
      lower.includes(k)
    );
  const isMembersQuery =
    ['active member', 'kitne member', 'members active', 'members kitne', 'सदस्य'].some((k) =>
      lower.includes(k)
    ) && !lower.includes('contribution');
  const isAuditQuery =
    ['audit', 'correction activit', 'correction history', 'recent correction', 'दुरुस्ती', 'सुधार'].some((k) =>
      lower.includes(k)
    );
  const isUnverifiedQuery =
    ['verify nahi', 'unverified', 'bina verify', 'verify hue', 'नॉट व्हेरिफाई', 'वेरिफाई नहीं'].some((k) =>
      lower.includes(k)
    );
  const isReceiptQuery =
    (['receipt', 'ocr', 'bill', 'रसीद', 'पावती'].some((k) => lower.includes(k)) &&
      ['kitna', 'amount', 'dikh raha', 'upload', 'submit', 'कितना', 'किती'].some((k) => lower.includes(k))) ||
    ['receipt submit', 'receipt upload', 'अपलोड'].some((k) => lower.includes(k));
  const isReceiptUploadHelp =
    isReceiptQuery && ['submit', 'upload', 'kahan', 'kaise', 'अपलोड'].some((k) => lower.includes(k));
  const isDiscrepancyQuery =
    ['discrepanc', 'difference', 'mismatch', 'resolve nahi', 'farq', 'issue', 'अंतर', 'तफावत', 'विसंगती'].some(
      (k) => lower.includes(k)
    );
  const isRevenueQuery =
    ['payment receive', 'kitna payment receive', 'revenue', 'buyer se', 'प्रदान', 'प्राप्त'].some((k) =>
      lower.includes(k)
    );
  const isSettlementPendingDistQuery =
    ['distribute karna baaki', 'baaki hai distribute', 'kitna amount distribute', 'बाकी'].some((k) =>
      lower.includes(k)
    ) && (lower.includes('distribute') || lower.includes('settlement'));
  const isPendingConfirmationsQuery =
    ['confirmation ke liye pending', 'confirm nahi', 'pending confirmation', 'कन्फर्मेशन'].some((k) =>
      lower.includes(k)
    );
  const isProductionQuery =
    ['produce hue', 'produced', 'kitne packets produce', 'utpadan', 'उत्पादन'].some((k) =>
      lower.includes(k)
    );
  const isDeliveryQuery =
    ['deliver ho chuke', 'delivered', 'kitne packets deliver', 'डिलीवर', 'वितरण'].some((k) =>
      lower.includes(k)
    );
  const isOrdersReadyQuery =
    ['settlement approval ke liye ready', 'ready for settlement', 'settlement ke liye ready'].some((k) =>
      lower.includes(k)
    );
  const isPendingOrdersQuery =
    ['reconciliation ke liye pending', 'orders pending', 'kaunse orders abhi'].some((k) =>
      lower.includes(k)
    ) && lower.includes('order');
  const isOrderStatementQuery =
    ['order statement', 'statement dikhao', 'passport', 'स्टेटमेंट'].some((k) => lower.includes(k));
  const isMyContributionsQuery =
    (['meri pending contribution', 'meri contribution', 'my contribution', 'mere contribution'].some((k) =>
      lower.includes(k)
    ) ||
      (lower.includes('pending contribution') && session.role === 'member')) &&
    !lower.includes('banaye');
  const isPaymentStatusQuery =
    ['mera payment hua', 'payment hua kya', 'payment status', 'mila kya'].some((k) => lower.includes(k));

  const isDisputeMutation =
    ['galat hai', 'galat', 'dispute', 'correction request', 'nahi,', 'सही करो', 'चूक आहे'].some((k) =>
      lower.includes(k)
    ) || Boolean(correctionPattern);

  const isConfirmMutation =
    ['confirm my contribution', 'entry confirm karo', 'haan entry sahi hai', 'मंजूर'].some((k) =>
      lower.includes(k)
    );

  const isCreateOrderMutation =
    ['naya collective order', 'naya order', 'new order', 'create order', 'order create', 'नवीन ऑर्डर', 'नया ऑर्डर'].some(
      (k) => lower.includes(k)
    );

  const isRecordPaymentMutation =
    ['payment kiya', 'payout record', 'paid to', 'bhugtan kiya', 'settlement mein se'].some((k) =>
      lower.includes(k)
    ) && !lower.includes('hua kya') && !lower.includes('receive hua');

  const isExpenseQuery =
    (['kharch', 'expense', 'packaging expense', 'transport expense'].some((k) => lower.includes(k)) &&
      ['kitna', 'tha', 'hua hai?', 'batao', 'how much', 'total', 'कितना', 'किती'].some((k) =>
        lower.includes(k)
      ) &&
      !['maine ', 'hamne ', 'i spent', 'record', 'darj', 'likh', 'कि मैंने'].some((k) =>
        lower.includes(k)
      )) ||
    (usesBackRef && lower.includes('kitna'));

  const isRecordExpenseMutation =
    ['kharch', 'expense', 'spent', 'paid for', 'bhada', 'खर्च'].some((k) => lower.includes(k)) &&
    !isExpenseQuery &&
    !isUnverifiedQuery;

  const isRecordContributionMutation =
    ['banaye', 'pack kiye', 'taiyar', 'tayar', 'produced', 'packets', 'boxes', 'jars', 'pouches', 'बनाए', 'तयार केले'].some(
      (k) => lower.includes(k)
    ) &&
    !isProductionQuery &&
    !isDeliveryQuery &&
    !isDiscrepancyQuery &&
    !isDisputeMutation &&
    !isMyContributionsQuery;

  const isSettlementQuery =
    ['settlement', 'kitna payment milega', 'hisab', 'hisaab', 'mera share', 'kitna milega', 'किती पैसे मिळतील'].some(
      (k) => lower.includes(k)
    );

  // If pending draft exists and user is giving a slot-fill answer (just an order code, number, category, payment method, product name, etc.)
  const isLikelySlotFill =
    Boolean(pendingDraft) &&
    !isStatusQuery &&
    !isGroupsQuery &&
    !isMembersQuery &&
    !isAuditQuery &&
    !isDiscrepancyQuery &&
    !isRevenueQuery &&
    !isReceiptQuery &&
    !isUnverifiedQuery &&
    !isSettlementQuery &&
    (Boolean(explicitOrder) ||
      primaryNumber !== undefined ||
      Boolean(explicitCategory) ||
      Boolean(explicitPaymentMethod) ||
      Boolean(explicitRef) ||
      Boolean(explicitMember) ||
      (pendingDraft?.intent === 'create_order' && cleanTranscript.length >= 4));

  if (isLikelySlotFill && pendingDraft) {
    intent = pendingDraft.intent;
  } else if (isStatusQuery) {
    intent = 'query_system_status';
  } else if (isGroupsQuery) {
    intent = 'query_groups';
  } else if (isMembersQuery) {
    intent = 'query_members';
  } else if (isAuditQuery) {
    intent = 'query_audit_history';
  } else if (isUnverifiedQuery) {
    intent = 'query_unverified_expenses';
  } else if (isReceiptUploadHelp) {
    intent = 'query_receipt_upload_help';
  } else if (isReceiptQuery) {
    intent = 'query_receipts';
  } else if (isDiscrepancyQuery) {
    intent = 'query_discrepancies';
  } else if (isRevenueQuery) {
    intent = 'query_revenue';
  } else if (isSettlementPendingDistQuery) {
    intent = 'query_settlement_pending';
  } else if (isPendingConfirmationsQuery) {
    intent = 'query_pending_confirmations';
  } else if (isProductionQuery) {
    intent = 'query_production';
  } else if (isDeliveryQuery) {
    intent = 'query_delivery';
  } else if (isOrdersReadyQuery) {
    intent = 'query_orders_ready';
  } else if (isPendingOrdersQuery) {
    intent = 'query_pending_orders';
  } else if (isOrderStatementQuery) {
    intent = 'query_order_statement';
  } else if (isMyContributionsQuery) {
    intent = 'query_my_contributions';
  } else if (isPaymentStatusQuery) {
    intent = 'query_payment_status';
  } else if (isDisputeMutation) {
    intent = 'dispute_contribution';
  } else if (isConfirmMutation) {
    intent = 'confirm_contribution';
  } else if (isCreateOrderMutation) {
    intent = 'create_order';
  } else if (isRecordPaymentMutation) {
    intent = 'record_payment';
  } else if (isExpenseQuery) {
    intent = 'query_expenses';
  } else if (isRecordExpenseMutation) {
    intent = 'record_expense';
  } else if (isRecordContributionMutation) {
    intent = 'record_contribution';
  } else if (isSettlementQuery) {
    intent = 'explain_settlement';
  } else if (geminiHintIntent) {
    intent = geminiHintIntent;
  }

  // Resolve contextual order ONLY when explicit, back-referenced ("ismein"), or slot-filling!
  let targetOrder: CollectiveOrder | undefined = explicitOrder;
  if (!targetOrder && (usesBackRef || isLikelySlotFill) && prevContext.lastOrderId) {
    targetOrder = scopedWorkspace.orders.find((o) => o.id === prevContext.lastOrderId);
  }
  if (!targetOrder && isLikelySlotFill && pendingDraft?.orderId) {
    targetOrder = scopedWorkspace.orders.find((o) => o.id === pendingDraft.orderId);
  }

  const nextContext: VoiceConversationContext = {
    lastOrderId: targetOrder?.id || prevContext.lastOrderId,
    lastOrderCode: targetOrder?.orderCode || prevContext.lastOrderCode,
    lastMemberId: explicitMember?.id || prevContext.lastMemberId,
    lastMemberName: explicitMember?.name || prevContext.lastMemberName,
    lastIntent: intent,
    pendingDraft: null,
  };

  // =========================================================================
  // ROLE-BASED AUTHORISATION CHECKS (Enforced deterministically on server!)
  // =========================================================================
  const deny = (hi: string, mr: string, hinglish: string, en: string, code = 'FORBIDDEN_ROLE'): VoiceConverseResponse => {
    const msg = localizeText(language, { hi, mr, hinglish, en });
    return {
      intent,
      confidence: 0.95,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: '',
      spokenReply: msg,
      requiresConfirmation: false,
      authorized: false,
      errorCode: code,
      extracted: {
        orderCode: targetOrder?.orderCode || null,
        memberName: explicitMember?.name || null,
        amount: primaryNumber ?? null,
      },
      draft: null,
      context: prevContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  };

  if (intent === 'record_payment' && !['treasurer', 'admin'].includes(session.role)) {
    return deny(
      `अनुमति अस्वीकृत: ${roleLabel(session.role)} भुगतान (payout) दर्ज नहीं कर सकते। यह अधिकार केवल Treasurer या Administrator के पास है।`,
      `परवानगी नाकारली: ${roleLabel(session.role)} पेमेंट (payout) नोंदवू शकत नाहीत. हा अधिकार फक्त Treasurer किंवा Administrator कडे आहे.`,
      `Permission denied: ${roleLabel(session.role)} payout record nahi kar sakte. Sirf Treasurer ya Administrator approved settlement se payment record kar sakte hain.`,
      `Permission denied: ${roleLabel(session.role)} cannot record settlement payouts. Only a Treasurer or Administrator is authorised.`
    );
  }

  if (intent === 'create_order' && !['representative', 'admin'].includes(session.role)) {
    return deny(
      `अनुमति अस्वीकृत: नया सामूहिक ऑर्डर केवल Group Representative या Administrator ही बना सकते हैं।`,
      `परवानगी नाकारली: नवीन सामूहिक ऑर्डर फक्त Group Representative किंवा Administrator तयार करू शकतात.`,
      `Permission denied: Naya collective order sirf Group Representative ya Administrator hi create kar sakte hain.`,
      `Permission denied: Only a Group Representative or Administrator can create collective orders.`
    );
  }

  if (session.role === 'member') {
    if (['query_groups', 'query_members', 'query_unverified_expenses', 'query_orders_ready'].includes(intent)) {
      return deny(
        `सुरक्षा नियम: सदस्य पूरे समूह के प्रशासनिक या अन्य सदस्यों के निजी रिकॉर्ड नहीं देख सकते। आप अपने ऑर्डर, योगदान, रसीद और निपटान की जानकारी पूछ सकती हैं।`,
        `सुरक्षा नियम: सदस्य संपूर्ण गटाची प्रशासकीय किंवा इतर सदस्यांची खाजगी माहिती पाहू शकत नाहीत. तुम्ही तुमचे योगदान, पावत्या आणि हिशोब विचारू शकता.`,
        `Security rule: Member role se aap poore group ka admin data ya doosre members ke niji records nahi dekh saktin. Aap apna contribution, receipts aur settlement poochh sakti hain.`,
        `Access restricted: Members can only access their own contributions, receipts, and settlement details.`
      );
    }
    if (explicitMember && explicitMember.id !== session.memberId) {
      return deny(
        `सुरक्षा नियम: आप केवल अपने (${session.displayName}) योगदान और भुगतान देख या दर्ज कर सकती हैं, ${explicitMember.name} के निजी खाते की जानकारी नहीं।`,
        `सुरक्षा नियम: तुम्ही फक्त तुमचे स्वतःचे (${session.displayName}) योगदान आणि पेमेंट पाहू किंवा नोंदवू शकता, ${explicitMember.name} यांची खाजगी माहिती नाही.`,
        `Security rule: Aap sirf apne (${session.displayName}) records dekh ya darj kar sakti hain, ${explicitMember.name} ka niji hisaab nahi.`,
        `Access restricted: Members cannot view or modify records belonging to ${explicitMember.name}.`
      );
    }
    if (explicitUnscopedOrder && !scopedWorkspace.orders.some((o) => o.id === explicitUnscopedOrder.id)) {
      return deny(
        `आप ऑर्डर ${explicitUnscopedOrder.orderCode} से जुड़ी नहीं हैं, इसलिए इसके विवरण की अनुमति नहीं है।`,
        `तुम्ही ऑर्डर ${explicitUnscopedOrder.orderCode} शी संबंधित नाही आहात, त्यामुळे त्याची माहिती उपलब्ध नाही.`,
        `Aap Order ${explicitUnscopedOrder.orderCode} se judi nahi hain, isliye iske records dekhne ki anumati nahi hai.`,
        `Access restricted: You are not assigned to Order ${explicitUnscopedOrder.orderCode}.`
      );
    }
  }

  // =========================================================================
  // MUTATION FLOWS (ALWAYS REQUIRE EXPLICIT CONFIRMATION — NEVER AUTO-SAVE!)
  // =========================================================================
  if (intent === 'record_expense') {
    const mergedOrder =
      targetOrder ||
      (pendingDraft?.intent === 'record_expense' && pendingDraft.orderId
        ? scopedWorkspace.orders.find((o) => o.id === pendingDraft.orderId)
        : undefined);
    const mergedAmount =
      primaryNumber ?? (pendingDraft?.intent === 'record_expense' ? pendingDraft.amount : undefined);
    const mergedCategory =
      explicitCategory ||
      (pendingDraft?.intent === 'record_expense' ? pendingDraft.category : undefined) ||
      'other_approved';
    const mergedMember =
      session.role === 'member'
        ? workspace.members.find((m) => m.id === session.memberId)
        : explicitMember ||
          (pendingDraft?.intent === 'record_expense' && pendingDraft.memberId
            ? workspace.members.find((m) => m.id === pendingDraft.memberId)
            : undefined) ||
          workspace.members[0];
    const mergedMethod =
      explicitPaymentMethod ||
      (pendingDraft?.intent === 'record_expense' ? pendingDraft.paymentMethod : undefined) ||
      'upi';
    const mergedRef =
      explicitRef || (pendingDraft?.intent === 'record_expense' ? pendingDraft.transactionRef : undefined);

    const draft: VoiceActionDraft = {
      intent: 'record_expense',
      orderId: mergedOrder?.id,
      orderCode: mergedOrder?.orderCode,
      memberId: mergedMember?.id,
      memberName: mergedMember?.name,
      category: mergedCategory,
      amount: mergedAmount,
      paymentMethod: mergedMethod,
      transactionRef: mergedRef,
      notes: cleanTranscript,
    };

    if (!mergedOrder) {
      const prompt = localizeText(language, {
        hi: `यह ${mergedAmount ? `₹${mergedAmount} का ` : ''}खर्च किस ऑर्डर के लिए था? कृपया ऑर्डर कोड (जैसे HS-024 या HS-026) बताएं।`,
        mr: `हा ${mergedAmount ? `₹${mergedAmount} चा ` : ''}खर्च कोणत्या ऑर्डरसाठी होता? कृपया ऑर्डर कोड (जसे HS-024 किंवा HS-026) सांगा.`,
        hinglish: `Yeh ${mergedAmount ? `₹${mergedAmount} ka ` : ''}kharcha kis order ke liye tha? Kripya order code (jaise HS-024 ya HS-026) batayein.`,
        en: `Which order is this ${mergedAmount ? `₹${mergedAmount} ` : ''}expense for? Please specify an order code such as HS-024.`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.78,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          amount: mergedAmount ?? null,
          category: mergedCategory,
          memberName: mergedMember?.name || null,
          orderCode: null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    if (!mergedAmount || mergedAmount <= 0) {
      const prompt = localizeText(language, {
        hi: `ऑर्डर ${mergedOrder.orderCode} के खर्च की सही राशि (₹) स्पष्ट नहीं मिली। कृपया सटीक राशि बताएं।`,
        mr: `ऑर्डर ${mergedOrder.orderCode} च्या खर्चाची नेमकी रक्कम (₹) समजली नाही. कृपया रक्कम सांगा.`,
        hinglish: `Order ${mergedOrder.orderCode} ke kharch ki sahi rashi (₹) saaf nahi mili. Kripya sahi rashi batayein.`,
        en: `Please provide the exact ₹ expense amount for Order ${mergedOrder.orderCode}.`,
      });
      nextContext.pendingDraft = draft;
      nextContext.lastOrderId = mergedOrder.id;
      nextContext.lastOrderCode = mergedOrder.orderCode;
      return {
        intent,
        confidence: 0.65,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: mergedOrder.orderCode,
          category: mergedCategory,
          amount: null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const readback = localizeText(language, {
      hi: `क्या आप ऑर्डर ${mergedOrder.orderCode} में ₹${mergedAmount} का ${mergedCategory.replace('_', ' ')} खर्च (${mergedMember?.name || session.displayName}) सहेजना चाहते हैं? कृपया पुष्टि करें।`,
      mr: `तुम्हाला ऑर्डर ${mergedOrder.orderCode} मध्ये ₹${mergedAmount} चा ${mergedCategory.replace('_', ' ')} खर्च (${mergedMember?.name || session.displayName}) जतन करायचा आहे का? कृपया खात्री करा.`,
      hinglish: `Kya aap Order ${mergedOrder.orderCode} mein ₹${mergedAmount} ka ${mergedCategory.replace('_', ' ')} kharch (${mergedMember?.name || session.displayName}) save karna chahte hain? Confirm ya Edit karein.`,
      en: `Please confirm saving ₹${mergedAmount} (${mergedCategory.replace('_', ' ')}) expense under Order ${mergedOrder.orderCode}.`,
    });

    nextContext.lastOrderId = mergedOrder.id;
    nextContext.lastOrderCode = mergedOrder.orderCode;
    return {
      intent,
      confidence: 0.92,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        orderCode: mergedOrder.orderCode,
        memberName: mergedMember?.name || null,
        category: mergedCategory,
        amount: mergedAmount,
        paymentMethod: mergedMethod,
        transactionRef: mergedRef || null,
      },
      draft,
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  if (intent === 'record_contribution') {
    const mergedOrder =
      targetOrder ||
      (pendingDraft?.intent === 'record_contribution' && pendingDraft.orderId
        ? scopedWorkspace.orders.find((o) => o.id === pendingDraft.orderId)
        : undefined);
    const mergedQty =
      primaryNumber ?? (pendingDraft?.intent === 'record_contribution' ? pendingDraft.quantity : undefined);
    const mergedUnit =
      explicitUnit ||
      (pendingDraft?.intent === 'record_contribution' ? pendingDraft.unit : undefined) ||
      mergedOrder?.unit ||
      'packets';
    const mergedMember =
      session.role === 'member'
        ? workspace.members.find((m) => m.id === session.memberId)
        : explicitMember ||
          (pendingDraft?.intent === 'record_contribution' && pendingDraft.memberId
            ? workspace.members.find((m) => m.id === pendingDraft.memberId)
            : undefined);

    const draft: VoiceActionDraft = {
      intent: 'record_contribution',
      orderId: mergedOrder?.id,
      orderCode: mergedOrder?.orderCode,
      memberId: mergedMember?.id,
      memberName: mergedMember?.name,
      contributionType: 'production',
      quantity: mergedQty,
      unit: mergedUnit,
      notes: cleanTranscript,
    };

    if (!mergedOrder) {
      const prompt = localizeText(language, {
        hi: `यह ${mergedQty ? `${mergedQty} ${mergedUnit} का ` : ''}योगदान किस ऑर्डर के लिए है? कृपया ऑर्डर कोड (जैसे HS-024) बताएं।`,
        mr: `हे ${mergedQty ? `${mergedQty} ${mergedUnit} चे ` : ''}योगदान कोणत्या ऑर्डरसाठी आहे? कृपया ऑर्डर कोड (जसे HS-024) सांगा.`,
        hinglish: `Yeh ${mergedQty ? `${mergedQty} ${mergedUnit} ka ` : ''}contribution kis order ke liye hai? Kripya order code batayein.`,
        en: `Which order is this contribution for? Please specify an order code such as HS-024.`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.78,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          quantity: mergedQty ?? null,
          unit: mergedUnit,
          memberName: mergedMember?.name || null,
          orderCode: null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    if (!mergedQty || mergedQty <= 0) {
      const prompt = localizeText(language, {
        hi: `कृपया ऑर्डर ${mergedOrder.orderCode} के लिए सही मात्रा (जैसे "40 packets") स्पष्ट बताएं।`,
        mr: `कृपया ऑर्डर ${mergedOrder.orderCode} साठी नेमकी संख्या (जसे "40 packets") स्पष्ट सांगा.`,
        hinglish: `Order ${mergedOrder.orderCode} ke liye kripya matra (quantity) saaf batayein, jaise "40 packets".`,
        en: `Please provide the exact quantity (for example, 40 packets) for Order ${mergedOrder.orderCode}.`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.65,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: mergedOrder.orderCode,
          memberName: mergedMember?.name || null,
          quantity: null,
          unit: mergedUnit,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    if (!mergedMember) {
      const prompt = localizeText(language, {
        hi: `ऑर्डर ${mergedOrder.orderCode} में ${mergedQty} ${mergedUnit} किस सदस्य के नाम से दर्ज करने हैं?`,
        mr: `ऑर्डर ${mergedOrder.orderCode} मध्ये ${mergedQty} ${mergedUnit} कोणत्या सदस्याच्या नावावर नोंदवायचे आहेत?`,
        hinglish: `Order ${mergedOrder.orderCode} mein ${mergedQty} ${mergedUnit} kis member ke naam par darj karne hain?`,
        en: `Which member produced these ${mergedQty} ${mergedUnit} for Order ${mergedOrder.orderCode}?`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.72,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: mergedOrder.orderCode,
          quantity: mergedQty,
          unit: mergedUnit,
          memberName: null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const readback = localizeText(language, {
      hi: `क्या आप ${mergedMember.name} का ${mergedQty} ${mergedUnit} का योगदान ऑर्डर ${mergedOrder.orderCode} में सहेजना चाहते हैं? कृपया पुष्टि करें।`,
      mr: `${mergedMember.name} यांचे ${mergedQty} ${mergedUnit} योगदान ऑर्डर ${mergedOrder.orderCode} मध्ये जतन करायचे का? कृपया खात्री करा.`,
      hinglish: `Kya aap ${mergedMember.name} ka ${mergedQty} ${mergedUnit} ka contribution Order ${mergedOrder.orderCode} mein save karna chahte hain?`,
      en: `Please confirm recording ${mergedQty} ${mergedUnit} by ${mergedMember.name} for Order ${mergedOrder.orderCode}.`,
    });

    nextContext.lastOrderId = mergedOrder.id;
    nextContext.lastOrderCode = mergedOrder.orderCode;
    return {
      intent,
      confidence: 0.93,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        orderCode: mergedOrder.orderCode,
        memberName: mergedMember.name,
        quantity: mergedQty,
        unit: mergedUnit,
        contributionType: 'production',
      },
      draft,
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  if (intent === 'dispute_contribution') {
    const myContribs = scopedWorkspace.contributions.filter(
      (c) =>
        (!targetOrder || c.orderId === targetOrder.id) &&
        (session.role === 'member'
          ? c.memberId === session.memberId
          : !explicitMember || c.memberId === explicitMember.id)
    );
    const targetContrib = myContribs[0];
    if (!targetContrib) {
      const prompt = localizeText(language, {
        hi: 'संशोधन के लिए कोई संबंधित योगदान प्रविष्टि नहीं मिली। कृपया ऑर्डर कोड बताएं।',
        mr: 'दुरुस्तीसाठी संबंधित योगदान नोंद सापडली नाही. कृपया ऑर्डर कोड सांगा.',
        hinglish: 'Correction ke liye koi matching contribution entry nahi mili. Kripya order code batayein.',
        en: 'No matching contribution record was found to dispute. Please specify the order code.',
      });
      return {
        intent,
        confidence: 0.6,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {},
        draft: null,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const ord = workspace.orders.find((o) => o.id === targetContrib.orderId);
    const proposedQty = primaryNumber;
    const draft: VoiceActionDraft = {
      intent: 'dispute_contribution',
      orderId: targetContrib.orderId,
      orderCode: ord?.orderCode,
      memberId: targetContrib.memberId,
      memberName: targetContrib.memberName,
      contributionId: targetContrib.id,
      quantity: proposedQty ?? targetContrib.quantity,
      unit: explicitUnit || targetContrib.unit,
      proposedCorrection: proposedQty
        ? `${proposedQty} ${explicitUnit || targetContrib.unit} (voice correction requested; recorded was ${targetContrib.quantity} ${targetContrib.unit})`
        : cleanTranscript,
    };

    if (!proposedQty) {
      const prompt = localizeText(language, {
        hi: `आपकी दर्ज प्रविष्टि ${targetContrib.quantity} ${targetContrib.unit} है। कृपया बताएं कि सही संख्या क्या होनी चाहिए?`,
        mr: `तुमची नोंदवलेली संख्या ${targetContrib.quantity} ${targetContrib.unit} आहे. कृपया बरोबर संख्या किती असावी ते सांगा.`,
        hinglish: `Aapki recorded entry ${targetContrib.quantity} ${targetContrib.unit} hai. Kripya sahi matra batayein.`,
        en: `The recorded quantity is ${targetContrib.quantity} ${targetContrib.unit}. What is the correct quantity?`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.72,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: ord?.orderCode || null,
          memberName: targetContrib.memberName,
          quantity: null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const readback = localizeText(language, {
      hi: `मूल प्रविष्टि (${targetContrib.quantity} ${targetContrib.unit}) सुरक्षित रहेगी। क्या आप ऑर्डर ${ord?.orderCode || ''} के लिए "${proposedQty} ${draft.unit}" का संशोधन अनुरोध (Correction Request) सबमिट करना चाहती हैं?`,
      mr: `मूळ नोंद (${targetContrib.quantity} ${targetContrib.unit}) तशीच राहील. तुम्हाला ऑर्डर ${ord?.orderCode || ''} साठी "${proposedQty} ${draft.unit}" ची दुरुस्ती विनंती पाठवायची आहे का?`,
      hinglish: `Original entry (${targetContrib.quantity} ${targetContrib.unit}) overwrite nahi hogi. Kya aap Order ${ord?.orderCode || ''} ke liye "${proposedQty} ${draft.unit}" ka correction/dispute request submit karna chahti hain?`,
      en: `Original entry (${targetContrib.quantity} ${targetContrib.unit}) will remain in audit history. Submit correction request for ${proposedQty} ${draft.unit} on ${ord?.orderCode || ''}?`,
    });

    return {
      intent,
      confidence: 0.91,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        orderCode: ord?.orderCode || null,
        memberName: targetContrib.memberName,
        quantity: proposedQty,
        unit: draft.unit,
      },
      draft,
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  if (intent === 'confirm_contribution') {
    const pendingContrib = scopedWorkspace.contributions.find(
      (c) =>
        c.confirmationStatus === 'pending' &&
        (!targetOrder || c.orderId === targetOrder.id) &&
        (session.role === 'member'
          ? c.memberId === session.memberId
          : !explicitMember || c.memberId === explicitMember.id)
    );
    if (!pendingContrib) {
      const msg = localizeText(language, {
        hi: 'पुष्टि करने के लिए कोई लंबित योगदान प्रविष्टि नहीं मिली।',
        mr: 'पुष्टी करण्यासाठी कोणतीही प्रलंबित योगदान नोंद सापडली नाही.',
        hinglish: 'Confirm karne ke liye koi pending contribution entry nahi mili.',
        en: 'No pending contribution entry was found to confirm.',
      });
      return {
        intent,
        confidence: 0.85,
        needsClarification: false,
        clarificationPrompt: '',
        readbackConfirmation: '',
        spokenReply: msg,
        requiresConfirmation: false,
        authorized: true,
        extracted: {},
        draft: null,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }
    const ord = workspace.orders.find((o) => o.id === pendingContrib.orderId);
    const readback = localizeText(language, {
      hi: `क्या आप ऑर्डर ${ord?.orderCode || ''} में ${pendingContrib.memberName} के ${pendingContrib.quantity} ${pendingContrib.unit} योगदान की पुष्टि करना चाहते हैं?`,
      mr: `तुम्हाला ऑर्डर ${ord?.orderCode || ''} मध्ये ${pendingContrib.memberName} यांचे ${pendingContrib.quantity} ${pendingContrib.unit} योगदान मंजूर करायचे आहे का?`,
      hinglish: `Kya aap Order ${ord?.orderCode || ''} mein ${pendingContrib.memberName} ke ${pendingContrib.quantity} ${pendingContrib.unit} contribution ko confirm karna chahte hain?`,
      en: `Please confirm ${pendingContrib.memberName}'s contribution of ${pendingContrib.quantity} ${pendingContrib.unit} on ${ord?.orderCode || ''}.`,
    });
    return {
      intent,
      confidence: 0.9,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        orderCode: ord?.orderCode || null,
        memberName: pendingContrib.memberName,
        quantity: pendingContrib.quantity,
        unit: pendingContrib.unit,
      },
      draft: {
        intent: 'confirm_contribution',
        orderId: pendingContrib.orderId,
        orderCode: ord?.orderCode,
        memberId: pendingContrib.memberId,
        memberName: pendingContrib.memberName,
        contributionId: pendingContrib.id,
        quantity: pendingContrib.quantity,
        unit: pendingContrib.unit,
      },
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  if (intent === 'record_payment') {
    const mergedMember =
      explicitMember ||
      (pendingDraft?.intent === 'record_payment' && pendingDraft.memberId
        ? workspace.members.find((m) => m.id === pendingDraft.memberId)
        : undefined);
    const mergedAmount =
      primaryNumber ?? (pendingDraft?.intent === 'record_payment' ? pendingDraft.amount : undefined);
    const mergedMethod =
      explicitPaymentMethod ||
      (pendingDraft?.intent === 'record_payment' ? pendingDraft.paymentMethod : undefined) ||
      'upi';
    const mergedRef =
      explicitRef || (pendingDraft?.intent === 'record_payment' ? pendingDraft.transactionRef : undefined);

    let mergedOrder =
      targetOrder ||
      (pendingDraft?.intent === 'record_payment' && pendingDraft.orderId
        ? workspace.orders.find((o) => o.id === pendingDraft.orderId)
        : undefined);

    if (!mergedMember) {
      const prompt = localizeText(language, {
        hi: 'किस सदस्य को भुगतान दर्ज करना है? कृपया सदस्य का नाम बताएं।',
        mr: 'कोणत्या सदस्याला पेमेंट नोंदवायचे आहे? कृपया सदस्याचे नाव सांगा.',
        hinglish: 'Kis member ko payment record karna hai? Kripya member ka naam batayein.',
        en: 'Which member is receiving this settlement payment?',
      });
      nextContext.pendingDraft = {
        intent: 'record_payment',
        amount: mergedAmount,
        orderId: mergedOrder?.id,
        orderCode: mergedOrder?.orderCode,
        paymentMethod: mergedMethod,
        transactionRef: mergedRef,
      };
      return {
        intent,
        confidence: 0.72,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: { amount: mergedAmount ?? null, orderCode: mergedOrder?.orderCode || null },
        draft: nextContext.pendingDraft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    // Look up approved settlement rows with outstanding balance for this member
    const memberApprovedRows = workspace.settlements.filter(
      (s) => s.memberId === mergedMember.id && (s.status === 'approved' || s.status === 'partially_paid') && s.outstanding > 0
    );

    if (!mergedOrder && memberApprovedRows.length === 1) {
      mergedOrder = workspace.orders.find((o) => o.id === memberApprovedRows[0].orderId);
    }

    if (!mergedOrder) {
      const unapprovedPendingOrders = workspace.orders.filter(
        (o) =>
          o.reconciliationStatus !== 'closed' &&
          !workspace.settlements.some((s) => s.orderId === o.id && s.memberId === mergedMember.id)
      );
      const hintOrders =
        memberApprovedRows.length > 0
          ? memberApprovedRows
              .map((r) => `${workspace.orders.find((o) => o.id === r.orderId)?.orderCode || r.orderId} (Outstanding ₹${r.outstanding})`)
              .join(', ')
          : `No approved settlements currently have an unpaid balance for ${mergedMember.name}. Pending approval orders: ${unapprovedPendingOrders.map((o) => o.orderCode).join(', ')}.`;

      const prompt = localizeText(language, {
        hi: `${mergedMember.name} के लिए भुगतान किस ऑर्डर के स्वीकृत निपटान (approved settlement) से है? ${memberApprovedRows.length > 0 ? `बकाया स्वीकृत ऑर्डर: ${hintOrders}` : `अभी ${mergedMember.name} के किसी स्वीकृत निपटान पर बकाया नहीं है (${unapprovedPendingOrders.map((o) => o.orderCode).join(', ')} अभी स्वीकृति के लिए लंबित हैं)। कृपया ऑर्डर कोड बताएं या पहले निपटान स्वीकृत करें।`}`,
        mr: `${mergedMember.name} यांचे पेमेंट कोणत्या ऑर्डरच्या मंजूर सेटलमेंटमधून आहे? ${memberApprovedRows.length > 0 ? `बाकी मंजूर ऑर्डर: ${hintOrders}` : `सध्या ${mergedMember.name} यांच्या कोणत्याही मंजूर सेटलमेंटवर बाकी नाही (${unapprovedPendingOrders.map((o) => o.orderCode).join(', ')} मंजुरीसाठी प्रलंबित आहेत).`}`,
        hinglish: `${mergedMember.name} ko yeh payment kis order ke approved settlement se hai? ${memberApprovedRows.length > 0 ? `Approved orders: ${hintOrders}` : `Abhi ${mergedMember.name} ke kisi approved settlement mein balance baaki nahi hai (${unapprovedPendingOrders.map((o) => o.orderCode).join(', ')} abhi approval ke liye pending hain). Kripya pehle Settlements tab mein approve karein ya order code batayein.`}`,
        en: `Which order's approved settlement is this payment for? ${hintOrders}`,
      });

      nextContext.pendingDraft = {
        intent: 'record_payment',
        memberId: mergedMember.id,
        memberName: mergedMember.name,
        amount: mergedAmount,
        paymentMethod: mergedMethod,
        transactionRef: mergedRef,
      };
      return {
        intent,
        confidence: 0.78,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          memberName: mergedMember.name,
          amount: mergedAmount ?? null,
          paymentMethod: mergedMethod,
        },
        draft: nextContext.pendingDraft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    if (!mergedAmount || mergedAmount <= 0) {
      const prompt = localizeText(language, {
        hi: `ऑर्डर ${mergedOrder.orderCode} में ${mergedMember.name} को कितना भुगतान (₹) दर्ज करना है?`,
        mr: `ऑर्डर ${mergedOrder.orderCode} मध्ये ${mergedMember.name} यांना किती रक्कम (₹) द्यायची आहे?`,
        hinglish: `Order ${mergedOrder.orderCode} mein ${mergedMember.name} ko kitna payment (₹) record karna hai?`,
        en: `How much ₹ payment to ${mergedMember.name} should be recorded for Order ${mergedOrder.orderCode}?`,
      });
      nextContext.pendingDraft = {
        intent: 'record_payment',
        orderId: mergedOrder.id,
        orderCode: mergedOrder.orderCode,
        memberId: mergedMember.id,
        memberName: mergedMember.name,
        paymentMethod: mergedMethod,
        transactionRef: mergedRef,
      };
      return {
        intent,
        confidence: 0.75,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: mergedOrder.orderCode,
          memberName: mergedMember.name,
          amount: null,
        },
        draft: nextContext.pendingDraft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const approvedSettlement = workspace.settlements.find(
      (s) => s.orderId === mergedOrder!.id && s.memberId === mergedMember!.id
    );
    if (!approvedSettlement) {
      const prompt = localizeText(language, {
        hi: `ऑर्डर ${mergedOrder.orderCode} का निपटान (settlement) अभी स्वीकृत नहीं हुआ है। नियमों के अनुसार बिना स्वीकृति भुगतान दर्ज नहीं किया जा सकता। कृपया पहले Settlements टैब से ${mergedOrder.orderCode} का निपटान स्वीकृत करें।`,
        mr: `ऑर्डर ${mergedOrder.orderCode} चे सेटलमेंट अद्याप मंजूर झालेले नाही. मंजुरीशिवाय पेमेंट नोंदवता येत नाही. कृपया आधी Settlements टॅबमधून ${mergedOrder.orderCode} मंजूर करा.`,
        hinglish: `Order ${mergedOrder.orderCode} ka settlement abhi approve nahi hua hai. Niyam ke anusaar bina approval ke payout record nahi ho sakta. Kripya pehle Settlements tab se ${mergedOrder.orderCode} approve karein.`,
        en: `Order ${mergedOrder.orderCode} has no approved settlement yet. Please approve its settlement allocation before recording a payout.`,
      });
      return {
        intent,
        confidence: 0.9,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          orderCode: mergedOrder.orderCode,
          memberName: mergedMember.name,
          amount: mergedAmount,
        },
        draft: null,
        facts: { orderCode: mergedOrder.orderCode, settlementApproved: false },
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const draft: VoiceActionDraft = {
      intent: 'record_payment',
      orderId: mergedOrder.id,
      orderCode: mergedOrder.orderCode,
      memberId: mergedMember.id,
      memberName: mergedMember.name,
      amount: mergedAmount,
      paymentMethod: mergedMethod,
      transactionRef: mergedRef || `UPI-${Date.now().toString().slice(-6)}`,
    };
    const readback = localizeText(language, {
      hi: `क्या आप ऑर्डर ${mergedOrder.orderCode} के स्वीकृत निपटान (बकाया ₹${approvedSettlement.outstanding}) में से ${mergedMember.name} को ₹${mergedAmount} (${mergedMethod.toUpperCase()}) भुगतान दर्ज करना चाहते हैं?`,
      mr: `ऑर्डर ${mergedOrder.orderCode} च्या मंजूर सेटलमेंटमधून (बाकी ₹${approvedSettlement.outstanding}) ${mergedMember.name} यांना ₹${mergedAmount} (${mergedMethod.toUpperCase()}) पेमेंट नोंदवायचे का?`,
      hinglish: `Kya aap Order ${mergedOrder.orderCode} ke approved settlement (outstanding ₹${approvedSettlement.outstanding}) mein se ${mergedMember.name} ko ₹${mergedAmount} (${mergedMethod.toUpperCase()}) payment record karna chahte hain?`,
      en: `Confirm recording ₹${mergedAmount} (${mergedMethod.toUpperCase()}) payout to ${mergedMember.name} from Order ${mergedOrder.orderCode} approved settlement (outstanding ₹${approvedSettlement.outstanding})?`,
    });

    return {
      intent,
      confidence: 0.92,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        orderCode: mergedOrder.orderCode,
        memberName: mergedMember.name,
        amount: mergedAmount,
        paymentMethod: mergedMethod,
        transactionRef: draft.transactionRef || null,
      },
      draft,
      facts: {
        settlementId: approvedSettlement.id,
        outstanding: approvedSettlement.outstanding,
      },
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  if (intent === 'create_order') {
    const strippedProduct = !isCreateOrderMutation
      ? cleanTranscript
          .replace(/\b\d[\d,.]*\s*(?:packets?|boxes?|jars?|pouches?|units?|kg|rupees?|rupaye?|rs\.?)?\b/gi, ' ')
          .replace(/[₹]/g, ' ')
          .replace(/\b(ka|ke|ki|hai|order|for|agreed|value)\b/gi, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
    const productFromText =
      geminiProductName ||
      (pendingDraft?.intent === 'create_order' ? pendingDraft.productName : undefined) ||
      (strippedProduct.length >= 3 ? strippedProduct : undefined);
    const qty = numbers.length >= 1 ? numbers[0] : pendingDraft?.quantity;
    const agreedVal =
      numbers.length >= 2
        ? numbers[1]
        : pendingDraft?.agreedOrderValue ||
          (numbers.length === 1 && numbers[0] >= 1000 && pendingDraft?.quantity ? numbers[0] : undefined);

    const draft: VoiceActionDraft = {
      intent: 'create_order',
      productName: productFromText,
      quantity: qty && qty < 10000 ? qty : pendingDraft?.quantity,
      unit: explicitUnit || pendingDraft?.unit || 'packets',
      agreedOrderValue: agreedVal,
    };

    if (!draft.productName || !draft.quantity || !draft.agreedOrderValue) {
      const prompt = localizeText(language, {
        hi: `नया सामूहिक ऑर्डर बनाने के लिए कृपया उत्पाद का नाम, मात्रा (जैसे 150 boxes) और कुल अनुबंध मूल्य (₹ जैसे 18000) बताएं।`,
        mr: `नवीन सामूहिक ऑर्डर तयार करण्यासाठी कृपया उत्पादनाचे नाव, संख्या (जसे 150 boxes) आणि एकूण मूल्य (₹ जसे 18000) सांगा.`,
        hinglish: `Naya collective order create karne ke liye product ka naam, quantity (jaise 150 packets), aur agreed order value (₹ mein, jaise 15000) batayein.`,
        en: `To create a new collective order, please provide product name, required quantity, and agreed order value in ₹.`,
      });
      nextContext.pendingDraft = draft;
      return {
        intent,
        confidence: 0.76,
        needsClarification: true,
        clarificationPrompt: prompt,
        readbackConfirmation: '',
        spokenReply: prompt,
        requiresConfirmation: false,
        authorized: true,
        extracted: {
          productName: draft.productName || null,
          quantity: draft.quantity || null,
          unit: draft.unit || null,
          agreedOrderValue: draft.agreedOrderValue || null,
        },
        draft,
        context: nextContext,
        providerUsed: providerStatus.activeParserProvider,
      };
    }

    const readback = localizeText(language, {
      hi: `क्या आप "${draft.productName}" के लिए ${draft.quantity} ${draft.unit} (कुल मूल्य ₹${draft.agreedOrderValue}) का नया सामूहिक ऑर्डर बनाना चाहते हैं?`,
      mr: `"${draft.productName}" साठी ${draft.quantity} ${draft.unit} (एकूण मूल्य ₹${draft.agreedOrderValue}) ची नवीन सामूहिक ऑर्डर तयार करायची का?`,
      hinglish: `Kya aap "${draft.productName}" ke liye ${draft.quantity} ${draft.unit} (agreed value ₹${draft.agreedOrderValue}) ka naya collective order create karna chahte hain?`,
      en: `Confirm creating collective order for "${draft.productName}" (${draft.quantity} ${draft.unit}, agreed value ₹${draft.agreedOrderValue})?`,
    });
    return {
      intent,
      confidence: 0.91,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: readback,
      spokenReply: readback,
      requiresConfirmation: true,
      authorized: true,
      extracted: {
        productName: draft.productName,
        quantity: draft.quantity,
        unit: draft.unit,
        agreedOrderValue: draft.agreedOrderValue,
      },
      draft,
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  }

  // =========================================================================
  // READ-ONLY AUTHORISED QUERY INTENTS (LIVE DATABASE FACTS ONLY!)
  // =========================================================================
  const respondQuery = (
    reply: { hi: string; mr: string; hinglish: string; en: string },
    facts: Record<string, unknown>
  ): VoiceConverseResponse => {
    const spokenReply = localizeText(language, reply);
    return {
      intent,
      confidence: 0.92,
      needsClarification: false,
      clarificationPrompt: '',
      readbackConfirmation: '',
      spokenReply,
      requiresConfirmation: false,
      authorized: true,
      extracted: {
        orderCode: targetOrder?.orderCode || null,
        memberName: explicitMember?.name || null,
        category: explicitCategory || null,
      },
      draft: null,
      facts,
      context: nextContext,
      providerUsed: providerStatus.activeParserProvider,
    };
  };

  if (intent === 'query_system_status') {
    const bStatus = providerStatus.bhashiniConfigured ? 'Connected' : 'Not configured';
    const gStatus = providerStatus.googleSpeechConfigured ? 'Connected' : 'Not configured';
    const gemStatus = providerStatus.geminiAvailable ? 'Connected' : 'Not configured';
    return respondQuery(
      {
        hi: `सिस्टम स्थिति: BHASHINI (${bStatus}), Google Speech (${gStatus}), Gemini AI (${gemStatus}). वर्तमान में सक्रिय प्रदाता: ${providerStatus.activeProvider}।`,
        mr: `सिस्टीम स्थिती: BHASHINI (${bStatus}), Google Speech (${gStatus}), Gemini AI (${gemStatus}). सध्या सक्रिय प्रदाता: ${providerStatus.activeProvider}.`,
        hinglish: `Voice service status: BHASHINI ${bStatus}, Google Speech ${gStatus}, Gemini AI ${gemStatus}. Abhi active provider: ${providerStatus.activeProvider}.`,
        en: `Voice service status: BHASHINI (${bStatus}), Google Speech (${gStatus}), Gemini AI (${gemStatus}). Active provider: ${providerStatus.activeProvider}.`,
      },
      { ...providerStatus }
    );
  }

  if (intent === 'query_groups') {
    const names = workspace.groups.map((g) => `${g.name} (${g.registrationCode})`).join('; ');
    return respondQuery(
      {
        hi: `प्लेटफ़ॉर्म पर कुल ${workspace.groups.length} उत्पादक समूह पंजीकृत हैं: ${names}।`,
        mr: `प्लॅटफॉर्मवर एकूण ${workspace.groups.length} उत्पादक गट नोंदणीकृत आहेत: ${names}.`,
        hinglish: `Abhi platform par kul ${workspace.groups.length} producer group(s) registered hain: ${names}.`,
        en: `${workspace.groups.length} producer group(s) are registered: ${names}.`,
      },
      { groupCount: workspace.groups.length, groups: workspace.groups.map((g) => g.name) }
    );
  }

  if (intent === 'query_members') {
    const activeMembers = workspace.members.filter((m) => m.status === 'active');
    const names = activeMembers.map((m) => m.name).join(', ');
    return respondQuery(
      {
        hi: `समूह में कुल ${activeMembers.length} सक्रिय सदस्य हैं: ${names}।`,
        mr: `गटामध्ये एकूण ${activeMembers.length} सक्रिय सदस्य आहेत: ${names}.`,
        hinglish: `Group mein abhi ${activeMembers.length} active members hain: ${names}.`,
        en: `There are ${activeMembers.length} active members in the group: ${names}.`,
      },
      { activeMemberCount: activeMembers.length, members: activeMembers.map((m) => m.name) }
    );
  }

  if (intent === 'query_audit_history') {
    const recentCorrections = scopedWorkspace.corrections.slice(0, 3);
    const recentLogs = scopedWorkspace.auditLogs.slice(0, 3);
    const summaryList =
      recentCorrections.length > 0
        ? recentCorrections.map((c) => `${c.recordType}: ${c.oldValue} → ${c.newValue} (${c.approvedBy})`).join(' | ')
        : recentLogs.map((l) => l.summary).join(' | ');
    return respondQuery(
      {
        hi: `कुल ${scopedWorkspace.corrections.length} संशोधन (corrections) और ${scopedWorkspace.auditLogs.length} ऑडिट लॉग दर्ज हैं। हाल की गतिविधि: ${summaryList}`,
        mr: `एकूण ${scopedWorkspace.corrections.length} दुरुस्त्या आणि ${scopedWorkspace.auditLogs.length} ऑडिट नोंदी आहेत. अलीकडील नोंदी: ${summaryList}`,
        hinglish: `Kul ${scopedWorkspace.corrections.length} corrections aur ${scopedWorkspace.auditLogs.length} audit logs recorded hain. Recent activity: ${summaryList}`,
        en: `There are ${scopedWorkspace.corrections.length} correction records and ${scopedWorkspace.auditLogs.length} audit entries. Latest: ${summaryList}`,
      },
      {
        correctionsCount: scopedWorkspace.corrections.length,
        auditLogsCount: scopedWorkspace.auditLogs.length,
        recentCorrections,
      }
    );
  }

  if (intent === 'query_unverified_expenses') {
    const scopeOrdId = targetOrder?.id;
    const unverified = workspace.expenses.filter(
      (e) => (!scopeOrdId || e.orderId === scopeOrdId) && e.verificationStatus !== 'verified'
    );
    const total = unverified.reduce((s, e) => s + e.amount, 0);
    const details = unverified
      .map((e) => {
        const oc = workspace.orders.find((o) => o.id === e.orderId)?.orderCode || e.orderId;
        return `${oc}: ${e.memberName} ₹${e.amount} (${e.category}, ${e.verificationStatus.replace('_', ' ')})`;
      })
      .join('; ');
    return respondQuery(
      {
        hi:
          unverified.length === 0
            ? 'कोई असत्यापित खर्च लंबित नहीं है। सभी खर्च सत्यापित हैं।'
            : `अभी ${unverified.length} खर्च सत्यापित (verify) नहीं हुए हैं, कुल ₹${total}: ${details}। इन्हें सत्यापित पूल से बाहर रखा गया है।`,
        mr:
          unverified.length === 0
            ? 'कोणताही अप्रमाणित खर्च प्रलंबित नाही. सर्व खर्च प्रमाणित आहेत.'
            : `सध्या ${unverified.length} खर्च प्रमाणित झालेले नाहीत, एकूण ₹${total}: ${details}.`,
        hinglish:
          unverified.length === 0
            ? 'Koi unverified expense pending nahi hai. Sabhi expenses verified hain.'
            : `Abhi ${unverified.length} expenses verify nahi hue hain (kul ₹${total}): ${details}. Yeh verified settlement pool se alag rakhe gaye hain.`,
        en:
          unverified.length === 0
            ? 'There are no unverified expenses pending.'
            : `There are ${unverified.length} unverified/flagged expenses totalling ₹${total}: ${details}.`,
      },
      { unverifiedCount: unverified.length, unverifiedTotal: total, items: unverified }
    );
  }

  if (intent === 'query_receipts') {
    const scopeOrder = targetOrder || scopedWorkspace.orders[0];
    const orderEvidence = scopedWorkspace.evidence.filter((ev) => ev.orderId === scopeOrder.id);
    const mismatchMatch = scopedWorkspace.matches.find(
      (m) => m.orderId === scopeOrder.id && m.matchStatus === 'mismatch'
    );
    const summary = orderEvidence
      .map((ev) => `${ev.fileName} (${ev.ocrVendor || 'Vendor'}): OCR ₹${ev.ocrExtractedAmount ?? 'N/A'}`)
      .join('; ');
    const mismatchNote = mismatchMatch ? ` Alert: ${mismatchMatch.notes}` : '';
    return respondQuery(
      {
        hi: `ऑर्डर ${scopeOrder.orderCode} में ${orderEvidence.length} रसीदें अपलोड हैं: ${summary || 'कोई रसीद नहीं'}।${mismatchNote}`,
        mr: `ऑर्डर ${scopeOrder.orderCode} मध्ये ${orderEvidence.length} पावत्या अपलोड आहेत: ${summary || 'पावती नाही'}.${mismatchNote}`,
        hinglish: `Order ${scopeOrder.orderCode} mein ${orderEvidence.length} receipts uploaded hain: ${summary || 'koi receipt nahi'}.${mismatchNote}`,
        en: `Order ${scopeOrder.orderCode} has ${orderEvidence.length} receipt(s): ${summary || 'none'}.${mismatchNote}`,
      },
      { orderCode: scopeOrder.orderCode, evidenceCount: orderEvidence.length, evidence: orderEvidence }
    );
  }

  if (intent === 'query_discrepancies') {
    const scopeOrd = targetOrder;
    const discs = scopedWorkspace.discrepancies.filter(
      (d) =>
        (!scopeOrd || d.orderId === scopeOrd.id) &&
        (d.status === 'open' || d.status === 'clarification_submitted')
    );
    const summary = discs
      .map((d) => {
        const oc = workspace.orders.find((o) => o.id === d.orderId)?.orderCode || d.orderId;
        return `[${oc} · ${d.type.replace('_', ' ')}] ${d.description}`;
      })
      .join(' | ');
    return respondQuery(
      {
        hi:
          discs.length === 0
            ? `${scopeOrd ? `ऑर्डर ${scopeOrd.orderCode} में ` : ''}कोई अनसुलझी विसंगति (discrepancy) नहीं है।`
            : `${scopeOrd ? `ऑर्डर ${scopeOrd.orderCode} में ` : ''}${discs.length} अनसुलझी विसंगतियाँ हैं: ${summary}`,
        mr:
          discs.length === 0
            ? `${scopeOrd ? `ऑर्डर ${scopeOrd.orderCode} मध्ये ` : ''}कोणतीही प्रलंबित विसंगती नाही.`
            : `${scopeOrd ? `ऑर्डर ${scopeOrd.orderCode} मध्ये ` : ''}${discs.length} प्रलंबित विसंगती आहेत: ${summary}`,
        hinglish:
          discs.length === 0
            ? `${scopeOrd ? `Order ${scopeOrd.orderCode} mein ` : ''}koi unresolved discrepancy nahi hai.`
            : `${scopeOrd ? `Order ${scopeOrd.orderCode} mein ` : ''}abhi ${discs.length} unresolved discrepancies hain: ${summary}`,
        en:
          discs.length === 0
            ? `No unresolved discrepancies found${scopeOrd ? ` for ${scopeOrd.orderCode}` : ''}.`
            : `Found ${discs.length} open/review discrepancies${scopeOrd ? ` in ${scopeOrd.orderCode}` : ''}: ${summary}`,
      },
      { openDiscrepancyCount: discs.length, discrepancies: discs }
    );
  }

  if (intent === 'query_revenue') {
    if (targetOrder) {
      return respondQuery(
        {
          hi: `ऑर्डर ${targetOrder.orderCode} में अनुबंधित मूल्य (Agreed Value) ₹${targetOrder.agreedOrderValue} है और अब तक ₹${targetOrder.revenueReceived} प्राप्त हुए हैं।`,
          mr: `ऑर्डर ${targetOrder.orderCode} चे एकूण करार मूल्य ₹${targetOrder.agreedOrderValue} असून आतापर्यंत ₹${targetOrder.revenueReceived} प्राप्त झाले आहेत.`,
          hinglish: `Order ${targetOrder.orderCode} ka agreed order value ₹${targetOrder.agreedOrderValue} hai aur abhi tak ₹${targetOrder.revenueReceived} receive hua hai.`,
          en: `Order ${targetOrder.orderCode} has received ₹${targetOrder.revenueReceived} out of ₹${targetOrder.agreedOrderValue} agreed value.`,
        },
        {
          orderCode: targetOrder.orderCode,
          agreedOrderValue: targetOrder.agreedOrderValue,
          revenueReceived: targetOrder.revenueReceived,
        }
      );
    }
    const totalAgreed = scopedWorkspace.orders.reduce((s, o) => s + o.agreedOrderValue, 0);
    const totalReceived = scopedWorkspace.orders.reduce((s, o) => s + o.revenueReceived, 0);
    const breakdown = scopedWorkspace.orders
      .map((o) => `${o.orderCode}: ₹${o.revenueReceived}/₹${o.agreedOrderValue}`)
      .join(', ');
    return respondQuery(
      {
        hi: `सभी ${scopedWorkspace.orders.length} ऑर्डर्स में कुल ₹${totalAgreed} अनुबंध मूल्य में से अब तक ₹${totalReceived} प्राप्त हुए हैं (${breakdown})।`,
        mr: `सर्व ${scopedWorkspace.orders.length} ऑर्डर्समध्ये एकूण ₹${totalAgreed} पैकी आतापर्यंत ₹${totalReceived} प्राप्त झाले आहेत (${breakdown}).`,
        hinglish: `Sabhi ${scopedWorkspace.orders.length} orders mein kul agreed value ₹${totalAgreed} mein se abhi tak ₹${totalReceived} receive hue hain (${breakdown}).`,
        en: `Across ${scopedWorkspace.orders.length} orders, ₹${totalReceived} has been received out of ₹${totalAgreed} agreed value (${breakdown}).`,
      },
      { totalAgreed, totalReceived, breakdown }
    );
  }

  if (intent === 'query_expenses') {
    const scopeOrder = targetOrder || scopedWorkspace.orders[0];
    const orderExpenses = scopedWorkspace.expenses.filter(
      (e) => e.orderId === scopeOrder.id && (!explicitCategory || e.category === explicitCategory)
    );
    const verifiedSum = orderExpenses
      .filter((e) => e.verificationStatus === 'verified')
      .reduce((s, e) => s + e.amount, 0);
    const nonVerifiedSum = orderExpenses
      .filter((e) => e.verificationStatus !== 'verified')
      .reduce((s, e) => s + e.amount, 0);
    const catLabel = explicitCategory ? explicitCategory.replace('_', ' ') : 'total';
    const breakdown = orderExpenses
      .map((e) => `${e.memberName} ₹${e.amount} (${e.verificationStatus})`)
      .join(', ');
    return respondQuery(
      {
        hi: `ऑर्डर ${scopeOrder.orderCode} में प्रमाणित ${catLabel} खर्च ₹${verifiedSum} है${nonVerifiedSum > 0 ? ` और ₹${nonVerifiedSum} असत्यापित/विवादित है` : ''} (${breakdown || 'कोई प्रविष्टि नहीं'})।`,
        mr: `ऑर्डर ${scopeOrder.orderCode} मध्ये प्रमाणित ${catLabel} खर्च ₹${verifiedSum} आहे${nonVerifiedSum > 0 ? ` आणि ₹${nonVerifiedSum} अप्रमाणित आहे` : ''} (${breakdown || 'नोंद नाही'}).`,
        hinglish: `Order ${scopeOrder.orderCode} mein verified ${catLabel} expense ₹${verifiedSum} tha${nonVerifiedSum > 0 ? ` (aur ₹${nonVerifiedSum} abhi disputed/unverified hai)` : ''}: ${breakdown || 'koi entry nahi'}.`,
        en: `In Order ${scopeOrder.orderCode}, verified ${catLabel} expense is ₹${verifiedSum}${nonVerifiedSum > 0 ? ` (plus ₹${nonVerifiedSum} unverified/disputed)` : ''}: ${breakdown || 'no entries'}.`,
      },
      { orderCode: scopeOrder.orderCode, category: explicitCategory || 'all', verifiedSum, nonVerifiedSum }
    );
  }

  if (intent === 'query_settlement_pending') {
    const scopeOrder = targetOrder;
    if (scopeOrder) {
      const calc = calculateDeterministicSettlement({
        order: scopeOrder,
        members: workspace.members,
        contributions: workspace.contributions,
        expenses: workspace.expenses,
        discrepancies: workspace.discrepancies,
        payments: workspace.payments,
        allocationMethod: scopeOrder.approvedAllocationRule || 'quantity_based',
      });
      const alreadyPaid = workspace.payments
        .filter((p) => p.orderId === scopeOrder.id)
        .reduce((s, p) => s + p.amount, 0);
      const remaining = Math.max(0, calc.distributableAmount - alreadyPaid);
      return respondQuery(
        {
          hi: `ऑर्डर ${scopeOrder.orderCode} में कुल वितरित करने योग्य राशि ₹${calc.distributableAmount} है। इसमें से ₹${alreadyPaid} भुगतान हो चुका है और ₹${remaining} बांटना बाकी है।`,
          mr: `ऑर्डर ${scopeOrder.orderCode} मध्ये वाटप करण्यायोग्य रक्कम ₹${calc.distributableAmount} आहे. त्यापैकी ₹${alreadyPaid} भरले असून ₹${remaining} देणे बाकी आहे.`,
          hinglish: `Order ${scopeOrder.orderCode} mein distributable amount ₹${calc.distributableAmount} hai (₹${alreadyPaid} paid ho chuka, ₹${remaining} distribute karna baaki hai).`,
          en: `Order ${scopeOrder.orderCode} has ₹${remaining} remaining to distribute out of ₹${calc.distributableAmount} distributable surplus.`,
        },
        { orderCode: scopeOrder.orderCode, distributableAmount: calc.distributableAmount, alreadyPaid, remaining }
      );
    }

    const openSettlementSummaries = scopedWorkspace.orders.map((o) => {
      const calc = calculateDeterministicSettlement({
        order: o,
        members: workspace.members,
        contributions: workspace.contributions,
        expenses: workspace.expenses,
        discrepancies: workspace.discrepancies,
        payments: workspace.payments,
        allocationMethod: o.approvedAllocationRule || 'quantity_based',
      });
      const paid = workspace.payments.filter((p) => p.orderId === o.id).reduce((s, p) => s + p.amount, 0);
      const pending = Math.max(0, calc.distributableAmount - paid);
      return { orderCode: o.orderCode, distributable: calc.distributableAmount, paid, pending };
    });
    const totalPending = openSettlementSummaries.reduce((s, x) => s + x.pending, 0);
    const list = openSettlementSummaries.map((x) => `${x.orderCode}: ₹${x.pending} baaki (₹${x.paid} paid)`).join('; ');
    return respondQuery(
      {
        hi: `सभी ऑर्डर्स में कुल ₹${totalPending} वितरित करना बाकी है (${list})।`,
        mr: `सर्व ऑर्डर्समध्ये एकूण ₹${totalPending} वाटप करणे बाकी आहे (${list}).`,
        hinglish: `Sabhi orders mein kul ₹${totalPending} distribute karna baaki hai (${list}).`,
        en: `Across all orders, ₹${totalPending} remains to be distributed (${list}).`,
      },
      { totalPending, orders: openSettlementSummaries }
    );
  }

  if (intent === 'query_pending_confirmations') {
    const pendingContribs = scopedWorkspace.contributions.filter(
      (c) => (!targetOrder || c.orderId === targetOrder.id) && c.confirmationStatus === 'pending'
    );
    const list = pendingContribs
      .map((c) => {
        const oc = workspace.orders.find((o) => o.id === c.orderId)?.orderCode || c.orderId;
        return `${oc}: ${c.memberName} (${c.quantity} ${c.unit})`;
      })
      .join('; ');
    return respondQuery(
      {
        hi:
          pendingContribs.length === 0
            ? 'पुष्टि के लिए कोई योगदान लंबित नहीं है।'
            : `अभी ${pendingContribs.length} योगदान पुष्टि (confirmation) के लिए लंबित हैं: ${list}।`,
        mr:
          pendingContribs.length === 0
            ? 'मंजुरीसाठी कोणतेही योगदान प्रलंबित नाही.'
            : `सध्या ${pendingContribs.length} योगदान पुष्टीसाठी प्रलंबित आहेत: ${list}.`,
        hinglish:
          pendingContribs.length === 0
            ? 'Abhi koi contribution confirmation ke liye pending nahi hai.'
            : `Abhi ${pendingContribs.length} contributions confirmation ke liye pending hain: ${list}.`,
        en:
          pendingContribs.length === 0
            ? 'No contributions are currently pending confirmation.'
            : `${pendingContribs.length} contribution(s) are pending confirmation: ${list}.`,
      },
      { pendingCount: pendingContribs.length, pendingContribs }
    );
  }

  if (intent === 'query_production' || intent === 'query_delivery') {
    const scopeOrder = targetOrder || scopedWorkspace.orders[0];
    const item = scopedWorkspace.orderItems.find((i) => i.orderId === scopeOrder.id);
    if (!item) {
      return respondQuery(
        {
          hi: `ऑर्डर ${scopeOrder.orderCode} के लिए उत्पादन रिकॉर्ड नहीं मिला।`,
          mr: `ऑर्डर ${scopeOrder.orderCode} साठी उत्पादन नोंद सापडली नाही.`,
          hinglish: `Order ${scopeOrder.orderCode} ka production record nahi mila.`,
          en: `No production traceability record found for ${scopeOrder.orderCode}.`,
        },
        { orderCode: scopeOrder.orderCode }
      );
    }
    return respondQuery(
      {
        hi: `ऑर्डर ${scopeOrder.orderCode} (${item.itemName}): आवश्यक ${item.requiredQty} ${item.unit}, उत्पादित ${item.producedQty}, स्वीकृत ${item.acceptedQty}, अस्वीकृत ${item.rejectedQty}, और डिलीवर ${item.deliveredQty} ${item.unit}।`,
        mr: `ऑर्डर ${scopeOrder.orderCode} (${item.itemName}): आवश्यक ${item.requiredQty} ${item.unit}, उत्पादित ${item.producedQty}, मंजूर ${item.acceptedQty}, नाकारलेले ${item.rejectedQty}, आणि डिलिव्हर ${item.deliveredQty} ${item.unit}.`,
        hinglish: `Order ${scopeOrder.orderCode} mein ${item.producedQty} ${item.unit} produce hue, ${item.acceptedQty} accept hue (${item.rejectedQty} rejected), aur ${item.deliveredQty} ${item.unit} deliver ho chuke hain (required: ${item.requiredQty}).`,
        en: `Order ${scopeOrder.orderCode}: ${item.producedQty} ${item.unit} produced, ${item.acceptedQty} accepted (${item.rejectedQty} rejected), and ${item.deliveredQty} delivered out of ${item.requiredQty} required.`,
      },
      { orderCode: scopeOrder.orderCode, ...item }
    );
  }

  if (intent === 'query_orders_ready' || intent === 'query_pending_orders') {
    const pendingOrders = scopedWorkspace.orders.filter(
      (o) => o.reconciliationStatus !== 'closed' && o.reconciliationStatus !== 'reconciled'
    );
    const details = pendingOrders.map((o) => {
      const openDisc = scopedWorkspace.discrepancies.filter(
        (d) => d.orderId === o.id && (d.status === 'open' || d.status === 'clarification_submitted')
      ).length;
      const readyNote =
        openDisc === 0 ? 'Ready for settlement approval' : `${openDisc} open discrepancy/discrepancies before final approval`;
      return `${o.orderCode} (${o.reconciliationStatus}, ${readyNote})`;
    });
    return respondQuery(
      {
        hi: `मिलान (reconciliation) के लिए ${pendingOrders.length} ऑर्डर खुले हैं: ${details.join('; ')}।`,
        mr: `ताळमेळासाठी ${pendingOrders.length} ऑर्डर खुले आहेत: ${details.join('; ')}.`,
        hinglish: `Reconciliation ke liye abhi ${pendingOrders.length} orders open hain: ${details.join('; ')}.`,
        en: `${pendingOrders.length} order(s) are open for reconciliation/approval: ${details.join('; ')}.`,
      },
      { pendingOrdersCount: pendingOrders.length, details }
    );
  }

  if (intent === 'query_my_contributions') {
    const memberId = session.role === 'member' ? session.memberId : explicitMember?.id;
    const items = scopedWorkspace.contributions.filter(
      (c) => (!memberId || c.memberId === memberId) && (!targetOrder || c.orderId === targetOrder.id)
    );
    const pending = items.filter((c) => c.confirmationStatus !== 'confirmed');
    const summary = items
      .map((c) => {
        const oc = workspace.orders.find((o) => o.id === c.orderId)?.orderCode || c.orderId;
        return `${oc}: ${c.quantity} ${c.unit} (${c.confirmationStatus})`;
      })
      .join('; ');
    return respondQuery(
      {
        hi: `आपके कुल ${items.length} योगदान दर्ज हैं (${pending.length} लंबित/विवादित): ${summary || 'कोई प्रविष्टि नहीं'}।`,
        mr: `तुमची एकूण ${items.length} योगदाने नोंदवली आहेत (${pending.length} प्रलंबित/तक्रारीत): ${summary || 'नोंद नाही'}.`,
        hinglish: `Aapke kul ${items.length} contributions darj hain (${pending.length} pending/disputed): ${summary || 'koi entry nahi'}.`,
        en: `You have ${items.length} recorded contributions (${pending.length} pending/disputed): ${summary || 'none'}.`,
      },
      { totalCount: items.length, pendingCount: pending.length, items }
    );
  }

  if (intent === 'query_receipt_upload_help') {
    const myUnverified = scopedWorkspace.expenses.filter((e) => e.verificationStatus !== 'verified');
    return respondQuery(
      {
        hi: `अपना खर्च रसीद जमा करने के लिए बाईं ओर "My Receipts" (या Treasurer में "Expenses & Evidence") टैब खोलें और अपनी खर्च प्रविष्टि के सामने रसीद फोटो या PDF अपलोड करें। अभी आपकी ${myUnverified.length} असत्यापित/प्रतीक्षारत प्रविष्टि हैं।`,
        mr: `तुमची खर्चाची पावती सादर करण्यासाठी डाव्या बाजूला "My Receipts" टॅब उघडा आणि संबंधित खर्चासमोर फोटो किंवा PDF अपलोड करा. सध्या तुमची ${myUnverified.length} पावती बाकी/तपासणीखाली आहे.`,
        hinglish: `Apna expense receipt upload karne ke liye sidebar mein "My Receipts" tab kholiye aur apne expense par "Upload Receipt" button dabayein. OCR automatically amount check karega. Abhi ${myUnverified.length} unverified/disputed item(s) hain.`,
        en: `To submit an expense receipt, open "My Receipts" in the sidebar and upload your JPEG, PNG, WEBP, or PDF receipt next to the expense.`,
      },
      { pendingReceiptCount: myUnverified.length }
    );
  }

  if (intent === 'query_order_statement') {
    const scopeOrder = targetOrder || scopedWorkspace.orders[0];
    const calc = calculateDeterministicSettlement({
      order: scopeOrder,
      members: workspace.members,
      contributions: workspace.contributions,
      expenses: workspace.expenses,
      discrepancies: workspace.discrepancies,
      payments: workspace.payments,
      allocationMethod: scopeOrder.approvedAllocationRule || 'quantity_based',
    });
    const mId = session.role === 'member' ? session.memberId : explicitMember?.id || 'mem_priya';
    const mLine = calc.memberLines.find((l) => l.memberId === mId);
    return respondQuery(
      {
        hi: `ऑर्डर ${scopeOrder.orderCode} विवरण: प्राप्त ₹${calc.revenueReceived}, सत्यापित खर्च ₹${calc.verifiedExpensesTotal}, वितरण योग्य ₹${calc.distributableAmount}। ${mLine ? `${mLine.memberName} (${mLine.confirmedQuantity} इकाइयाँ) का शुद्ध हिस्सा ₹${mLine.netPayable} है (भुगतान ₹${mLine.alreadyPaid}, शेष ₹${mLine.outstanding})।` : ''} पूरा स्टेटमेंट "Order Passport" टैब से डाउनलोड कर सकते हैं।`,
        mr: `ऑर्डर ${scopeOrder.orderCode} तपशील: प्राप्त ₹${calc.revenueReceived}, प्रमाणित खर्च ₹${calc.verifiedExpensesTotal}, वाटप रक्कम ₹${calc.distributableAmount}. ${mLine ? `${mLine.memberName} यांचा निव्वळ हिस्सा ₹${mLine.netPayable} आहे.` : ''} संपूर्ण स्टेटमेंट "Order Passport" मधून डाउनलोड करा.`,
        hinglish: `Order ${scopeOrder.orderCode} statement: Received ₹${calc.revenueReceived}, Verified Expenses ₹${calc.verifiedExpensesTotal}, Surplus ₹${calc.distributableAmount}. ${mLine ? `${mLine.memberName} (${mLine.confirmedQuantity} units) ka net share ₹${mLine.netPayable} hai (Paid ₹${mLine.alreadyPaid}, Pending ₹${mLine.outstanding}).` : ''} Poora PDF statement "My Order Statements" / "Order Passport" tab se download karein.`,
        en: `Order ${scopeOrder.orderCode} statement: Revenue ₹${calc.revenueReceived}, Verified Expenses ₹${calc.verifiedExpensesTotal}, Distributable ₹${calc.distributableAmount}.${mLine ? ` ${mLine.memberName}'s net share: ₹${mLine.netPayable} (Paid ₹${mLine.alreadyPaid}, Outstanding ₹${mLine.outstanding}).` : ''}`,
      },
      { orderCode: scopeOrder.orderCode, calc, memberLine: mLine }
    );
  }

  // Settlement / Payment Status / Explain Settlement (default financial query)
  if (intent === 'explain_settlement' || intent === 'ask_payment' || intent === 'query_payment_status') {
    const scopeOrder =
      targetOrder ||
      (intent === 'query_payment_status'
        ? scopedWorkspace.orders.find((o) =>
            workspace.payments.some(
              (p) =>
                p.orderId === o.id &&
                p.memberId === (session.role === 'member' ? session.memberId : explicitMember?.id || 'mem_priya')
            )
          ) || scopedWorkspace.orders[0]
        : scopedWorkspace.orders[0]);

    const targetMemberId =
      session.role === 'member'
        ? session.memberId || 'mem_priya'
        : explicitMember?.id || 'mem_priya';

    const calc = calculateDeterministicSettlement({
      order: scopeOrder,
      members: workspace.members,
      contributions: workspace.contributions,
      expenses: workspace.expenses,
      discrepancies: workspace.discrepancies,
      payments: workspace.payments,
      allocationMethod: scopeOrder.approvedAllocationRule || 'quantity_based',
      existingStatus:
        scopeOrder.reconciliationStatus === 'closed' || scopeOrder.reconciliationStatus === 'reconciled'
          ? 'approved'
          : 'simulated',
    });

    const myLine = calc.memberLines.find((l) => l.memberId === targetMemberId);
    const allPaidForMember = workspace.payments
      .filter((p) => p.memberId === targetMemberId)
      .reduce((s, p) => s + p.amount, 0);
    const paidOrdersSummary = workspace.payments
      .filter((p) => p.memberId === targetMemberId)
      .map((p) => {
        const oc = workspace.orders.find((o) => o.id === p.orderId)?.orderCode || p.orderId;
        return `${oc}: ₹${p.amount} (${p.method.toUpperCase()})`;
      })
      .join(', ');

    const facts = {
      orderCode: scopeOrder.orderCode,
      revenueReceived: calc.revenueReceived,
      verifiedExpenses: calc.verifiedExpensesTotal,
      unverifiedExpenses: calc.unverifiedExpensesTotal,
      distributableAmount: calc.distributableAmount,
      memberName: myLine?.memberName || session.displayName,
      confirmedQuantity: myLine?.confirmedQuantity || 0,
      netPayable: myLine?.netPayable || 0,
      alreadyPaid: myLine?.alreadyPaid || 0,
      outstanding: myLine?.outstanding || 0,
      allOrdersPaidTotal: allPaidForMember,
      paidOrdersSummary,
      openDiscrepancyCount: calc.unresolvedDiscrepancyCount,
      settlementApproved:
        scopeOrder.reconciliationStatus === 'closed' || scopeOrder.reconciliationStatus === 'reconciled',
    };

    return respondQuery(
      {
        hi: `ऑर्डर ${facts.orderCode} में कुल ₹${facts.revenueReceived} प्राप्त हुए और ₹${facts.verifiedExpenses} सत्यापित खर्च हैं। बचे ₹${facts.distributableAmount} में से ${facts.memberName} (${facts.confirmedQuantity} इकाइयाँ) का शुद्ध हिस्सा ₹${facts.netPayable} है (भुगतान ₹${facts.alreadyPaid}, शेष ₹${facts.outstanding})। सभी ऑर्डर्स में कुल ₹${facts.allOrdersPaidTotal} प्राप्त हुए हैं${paidOrdersSummary ? ` (${paidOrdersSummary})` : ''}।`,
        mr: `ऑर्डर ${facts.orderCode} मध्ये एकूण ₹${facts.revenueReceived} प्राप्त झाले असून प्रमाणित खर्च ₹${facts.verifiedExpenses} आहे. शिल्लक ₹${facts.distributableAmount} मधून ${facts.memberName} (${facts.confirmedQuantity} युनिट्स) यांचा निव्वळ हिस्सा ₹${facts.netPayable} आहे (भरले ₹${facts.alreadyPaid}, बाकी ₹${facts.outstanding}). सर्व ऑर्डर्समध्ये एकूण ₹${facts.allOrdersPaidTotal} मिळाले आहेत.`,
        hinglish: `Order ${facts.orderCode} mein total ₹${facts.revenueReceived} receive hue aur ₹${facts.verifiedExpenses} verified kharch hue. Bache hue ₹${facts.distributableAmount} mein se ${facts.memberName} (${facts.confirmedQuantity} units) ka net hissa ₹${facts.netPayable} hai (Paid ₹${facts.alreadyPaid}, Baaki ₹${facts.outstanding}). Sabhi orders mein kul ₹${facts.allOrdersPaidTotal} payment mila hai${paidOrdersSummary ? ` (${paidOrdersSummary})` : ''}.`,
        en: `In Order ${facts.orderCode}, ₹${facts.revenueReceived} was received with ₹${facts.verifiedExpenses} verified expenses. Out of ₹${facts.distributableAmount} distributable surplus, ${facts.memberName}'s share (${facts.confirmedQuantity} units) is ₹${facts.netPayable} (Paid: ₹${facts.alreadyPaid}, Outstanding: ₹${facts.outstanding}). Total payouts received across orders: ₹${facts.allOrdersPaidTotal}.`,
      },
      facts
    );
  }

  // Fallback unclear message with helpful role-specific examples
  const roleExamples =
    session.role === 'treasurer'
      ? '"HS-024 mein 500 rupay transport kharch hua", "Kaunse expenses abhi verify nahi hue?", "Priya ko settlement payment"'
      : session.role === 'representative'
      ? '"Neha ne HS-024 ke liye 40 boxes banaye", "Order HS-024 mein kitne boxes produce hue?"'
      : session.role === 'admin'
      ? '"Kitne producer groups registered hain?", "Recent correction activities dikhao"'
      : '"Meri pending contribution dikhao", "HS-024 mein mujhe kitna payment milega?"';

  const clarification = localizeText(language, {
    hi: `मैं आपका अनुरोध पूरी तरह नहीं समझ पाया। कृपया इस तरह बोलें या लिखें: ${roleExamples}`,
    mr: `तुमची विनंती पूर्णपणे समजली नाही. कृपया असे विचारा: ${roleExamples}`,
    hinglish: `Mujhe aapka sawaal poori tarah samajh nahi aaya. Aap is tarah poochh sakte hain: ${roleExamples}`,
    en: `I didn't quite understand that request. Try asking: ${roleExamples}`,
  });

  return {
    intent: 'unclear',
    confidence: 0.3,
    needsClarification: true,
    clarificationPrompt: clarification,
    readbackConfirmation: '',
    spokenReply: clarification,
    requiresConfirmation: false,
    authorized: true,
    extracted: {},
    draft: null,
    context: nextContext,
    providerUsed: providerStatus.activeParserProvider,
  };
}

// ============================================================================
// SERVER SPEECH-TO-TEXT (BHASHINI / Google Cloud Speech / Gemini) & GEMINI TTS
// ============================================================================

export async function transcribeAudioServerSide(params: {
  audioBase64: string;
  mimeType: string;
  language: VoiceLanguage;
  ai: GoogleGenAI | null;
}): Promise<{ transcript: string; provider: string; confidence: number }> {
  const { audioBase64, mimeType, language, ai } = params;
  const cleanBase64 = String(audioBase64).replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64) {
    throw new Error('Empty audio recording received.');
  }
  if (Buffer.byteLength(cleanBase64, 'base64') > 6 * 1024 * 1024) {
    throw new Error('Audio clip exceeds 6MB limit.');
  }

  const langCode = language === 'mr-IN' ? 'mr-IN' : language === 'hi-IN' ? 'hi-IN' : 'en-IN';
  const shortLang = language === 'mr-IN' ? 'mr' : language === 'hi-IN' ? 'hi' : 'en';

  // 1. BHASHINI Pipeline (if configured)
  if (
    hasConfiguredKey(process.env.BHASHINI_API_KEY) &&
    hasConfiguredKey(process.env.BHASHINI_USER_ID) &&
    hasConfiguredKey(process.env.BHASHINI_PIPELINE_ID)
  ) {
    const bhashiniUserId = process.env.BHASHINI_USER_ID!.trim();
    const bhashiniApiKey = process.env.BHASHINI_API_KEY!.trim();
    const bhashiniPipelineId = process.env.BHASHINI_PIPELINE_ID!.trim();
    const resp = await fetch('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        userID: bhashiniUserId,
        ulcaApiKey: bhashiniApiKey,
        Authorization: bhashiniApiKey,
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: 'asr',
            config: {
              language: { sourceLanguage: shortLang },
              serviceId: bhashiniPipelineId,
              audioFormat: mimeType.includes('wav') ? 'wav' : 'webm',
              samplingRate: 16000,
            },
          },
        ],
        inputData: {
          audio: [{ audioContent: cleanBase64 }],
        },
      }),
    });
    if (!resp.ok) {
      throw new Error(`BHASHINI ASR error (${resp.status}). Please retry or type manually.`);
    }
    const data: any = await resp.json();
    const transcript = data?.pipelineResponse?.[0]?.output?.[0]?.source || '';
    if (!transcript) {
      throw new Error('BHASHINI returned empty audio transcription. Please repeat clearly.');
    }
    return { transcript, provider: 'BHASHINI ASR Pipeline', confidence: 0.9 };
  }

  // 2. Google Cloud Speech-to-Text (if configured)
  const googleSpeechKey = process.env.GOOGLE_SPEECH_API_KEY;
  if (hasConfiguredKey(googleSpeechKey)) {
    const encoding = mimeType.includes('webm')
      ? 'WEBM_OPUS'
      : mimeType.includes('ogg')
      ? 'OGG_OPUS'
      : 'LINEAR16';
    const resp = await fetch(
      `https://speech.googleapis.com/v1/speech:recognize?key=${encodeURIComponent(
        googleSpeechKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            encoding,
            languageCode: langCode,
            alternativeLanguageCodes: ['hi-IN', 'mr-IN', 'en-IN'],
            enableAutomaticPunctuation: true,
          },
          audio: { content: cleanBase64 },
        }),
      }
    );
    if (!resp.ok) {
      throw new Error(`Google Speech API failed (${resp.status}).`);
    }
    const data: any = await resp.json();
    const firstAlt = data?.results?.[0]?.alternatives?.[0];
    if (!firstAlt?.transcript) {
      throw new Error('No speech recognized in audio recording. Please speak clearly.');
    }
    return {
      transcript: firstAlt.transcript,
      provider: 'Google Cloud Speech-to-Text',
      confidence: typeof firstAlt.confidence === 'number' ? firstAlt.confidence : 0.85,
    };
  }

  // 3. Gemini 3.5 Transcribe (if GEMINI_API_KEY is configured)
  if (ai) {
    const resp = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: [
        {
          inlineData: {
            mimeType: mimeType || 'audio/webm',
            data: cleanBase64,
          },
        },
        {
          text: `Transcribe the spoken Hindi, Marathi, Hinglish, or Indian English audio accurately. Preferred language hint: ${language}. Return only the spoken text, preserving numbers and order codes like HS-024.`,
        },
      ],
    });
    const transcript = (resp.text || '').trim();
    if (!transcript) {
      throw new Error('Could not transcribe audio clearly. Please repeat or type below.');
    }
    return { transcript, provider: 'Gemini Speech Transcription', confidence: 0.9 };
  }

  const err: any = new Error(
    'Server speech transcription is not configured (BHASHINI, Google Speech, and GEMINI_API_KEY are unset). Please use browser Web Speech microphone or type your message.'
  );
  err.statusCode = 503;
  throw err;
}

function pcmToWavBase64(pcmBase64: string, sampleRate = 24000, channels = 1, bitDepth = 16): string {
  const pcmBuf = Buffer.from(pcmBase64, 'base64');
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const wavHeader = Buffer.alloc(44);
  wavHeader.write('RIFF', 0);
  wavHeader.writeUInt32LE(36 + pcmBuf.length, 4);
  wavHeader.write('WAVE', 8);
  wavHeader.write('fmt ', 12);
  wavHeader.writeUInt32LE(16, 16);
  wavHeader.writeUInt16LE(1, 20);
  wavHeader.writeUInt16LE(channels, 22);
  wavHeader.writeUInt32LE(sampleRate, 24);
  wavHeader.writeUInt32LE(byteRate, 28);
  wavHeader.writeUInt16LE(blockAlign, 32);
  wavHeader.writeUInt16LE(bitDepth, 34);
  wavHeader.write('data', 36);
  wavHeader.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([wavHeader, pcmBuf]).toString('base64');
}

export async function synthesizeSpeechServerSide(params: {
  text: string;
  language: VoiceLanguage;
  ai: GoogleGenAI | null;
}): Promise<{ configured: boolean; audioBase64?: string; mimeType?: string; provider: string }> {
  const { text, ai } = params;
  if (!ai) {
    return { configured: false, provider: 'Browser SpeechSynthesis Fallback' };
  }
  const resp = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: text.slice(0, 600),
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });
  const part = resp.candidates?.[0]?.content?.parts?.[0];
  const inline = (part as any)?.inlineData;
  if (!inline?.data) {
    return { configured: false, provider: 'Browser SpeechSynthesis Fallback' };
  }
  const rawMime = String(inline.mimeType || 'audio/pcm');
  if (rawMime.includes('wav')) {
    return {
      configured: true,
      audioBase64: inline.data,
      mimeType: 'audio/wav',
      provider: 'Gemini TTS',
    };
  }
  return {
    configured: true,
    audioBase64: pcmToWavBase64(inline.data),
    mimeType: 'audio/wav',
    provider: 'Gemini TTS',
  };
}
