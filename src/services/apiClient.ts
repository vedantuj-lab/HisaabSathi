import {
  AllocationMethod,
  AuthSession,
  HisaabWorkspaceState,
  SettlementCalculationResult,
  UserRole,
  VoiceConversationContext,
  VoiceConverseResponse,
  VoiceLanguage,
  VoiceProviderStatus,
} from '../types/hisaab.ts';

const OFFLINE_QUEUE_KEY = 'hisaab_offline_outbox_v1';

export interface OfflinePendingItem {
  id: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  body: Record<string, unknown>;
  label: string;
  createdAt: string;
}

class ApiClient {
  private authToken: string | null = null;

  setToken(token: string | null) {
    this.authToken = token;
  }

  getToken(): string | null {
    return this.authToken;
  }

  private async request<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data as T;
  }

  getOfflineOutbox(): OfflinePendingItem[] {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  queueOfflineMutation(item: Omit<OfflinePendingItem, 'id' | 'createdAt'>): OfflinePendingItem[] {
    const existing = this.getOfflineOutbox();
    const next: OfflinePendingItem[] = [
      ...existing,
      {
        ...item,
        id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
      },
    ];
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    return next;
  }

  async flushOfflineOutbox(): Promise<{ synced: number; remaining: number; errors: string[] }> {
    const items = this.getOfflineOutbox();
    if (items.length === 0) return { synced: 0, remaining: 0, errors: [] };

    const remaining: OfflinePendingItem[] = [];
    const errors: string[] = [];
    let synced = 0;

    for (const item of items) {
      try {
        await this.request(item.endpoint, {
          method: item.method,
          body: JSON.stringify(item.body),
        });
        synced++;
      } catch (err: any) {
        // 409 means idempotency key already saved previously -> safe to drop from outbox
        if (String(err.message).toLowerCase().includes('duplicate')) {
          synced++;
        } else {
          remaining.push(item);
          errors.push(err.message);
        }
      }
    }

    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    return { synced, remaining: remaining.length, errors };
  }

  loginRole(payload: {
    role: UserRole;
    identifier?: string;
    memberId?: string;
    displayName?: string;
    authMode?: 'firebase_google' | 'local_prototype';
  }) {
    return this.request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getWorkspace() {
    return this.request<HisaabWorkspaceState>('/api/workspace');
  }

  getProviderStatus() {
    return this.request<VoiceProviderStatus>('/api/voice/provider-status');
  }

  testRestrictedMemberAccess(memberId: string) {
    return this.request<unknown>(`/api/members/${memberId}/private`);
  }

  createGroup(payload: { name: string; location: string; registrationCode?: string }) {
    return this.request('/api/groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  addMember(payload: {
    name: string;
    role: UserRole;
    phone: string;
    upiHandle: string;
    preferredLanguage: VoiceLanguage;
    groupId?: string;
  }) {
    return this.request('/api/members', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  createOrder(payload: Record<string, unknown>) {
    return this.request('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateOrder(orderId: string, payload: Record<string, unknown>) {
    return this.request(`/api/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  updateTraceability(orderId: string, payload: Record<string, unknown>) {
    return this.request(`/api/orders/${orderId}/traceability`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  recordContribution(payload: Record<string, unknown>) {
    return this.request('/api/contributions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  confirmContribution(
    id: string,
    payload: { response: 'confirmed' | 'disputed' | 'correction_requested'; proposedCorrection?: string }
  ) {
    return this.request(`/api/contributions/${id}/confirm`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  recordExpense(payload: Record<string, unknown>) {
    return this.request('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  uploadEvidenceOcr(payload: Record<string, unknown>) {
    return this.request('/api/evidence/ocr', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  correctExpense(
    expenseId: string,
    payload: { newAmount?: number; newVerificationStatus?: string; reason: string }
  ) {
    return this.request(`/api/expenses/${expenseId}/correct`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  clarifyDiscrepancy(id: string, clarificationNote: string) {
    return this.request(`/api/discrepancies/${id}/clarify`, {
      method: 'POST',
      body: JSON.stringify({ clarificationNote }),
    });
  }

  resolveDiscrepancy(
    id: string,
    status: 'resolved' | 'dismissed' | 'open',
    resolutionNote: string
  ) {
    return this.request(`/api/discrepancies/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ status, resolutionNote }),
    });
  }

  simulateSettlements(orderId: string, otherApprovedDeductions = 0) {
    return this.request<Record<AllocationMethod, SettlementCalculationResult>>(
      '/api/reconciliation/simulate',
      {
        method: 'POST',
        body: JSON.stringify({ orderId, otherApprovedDeductions }),
      }
    );
  }

  approveSettlement(
    orderId: string,
    payload: { allocationMethod: AllocationMethod; notes: string; closeOrder: boolean }
  ) {
    return this.request(`/api/settlements/${orderId}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  recordPayment(payload: Record<string, unknown>) {
    return this.request('/api/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  converseVoice(
    transcript: string,
    language: VoiceLanguage,
    context?: VoiceConversationContext
  ) {
    return this.request<VoiceConverseResponse>('/api/voice/converse', {
      method: 'POST',
      body: JSON.stringify({ transcript, language, context }),
    });
  }

  transcribeAudio(audioBase64: string, mimeType: string, language: VoiceLanguage) {
    return this.request<{ transcript: string; provider: string; confidence: number }>(
      '/api/voice/transcribe',
      {
        method: 'POST',
        body: JSON.stringify({ audioBase64, mimeType, language }),
      }
    );
  }

  requestServerTts(text: string, language: VoiceLanguage) {
    return this.request<{
      configured: boolean;
      audioBase64?: string;
      mimeType?: string;
      provider: string;
    }>('/api/voice/tts', {
      method: 'POST',
      body: JSON.stringify({ text, language }),
    });
  }

  markVoiceConfirmed() {
    return this.request<{ ok: boolean }>('/api/voice/confirm-log', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  parseVoice(transcript: string, language: VoiceLanguage, context?: VoiceConversationContext) {
    return this.request<any>('/api/voice/parse', {
      method: 'POST',
      body: JSON.stringify({ transcript, language, context }),
    });
  }

  explainVoiceSettlement(question: string, orderId: string, language: VoiceLanguage, memberId?: string) {
    return this.request<{ spokenReply: string; facts: Record<string, unknown> }>(
      '/api/voice/explain',
      {
        method: 'POST',
        body: JSON.stringify({ question, orderId, language, memberId }),
      }
    );
  }

  updateSettings(payload: { defaultLanguage?: VoiceLanguage; requireReceiptForAboveAmount?: number }) {
    return this.request('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }
}

export const apiClient = new ApiClient();
