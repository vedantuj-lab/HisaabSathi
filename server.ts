import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { createInitialSeedState } from './src/data/seedData.ts';
import {
  calculateDeterministicSettlement,
  simulateAllAllocationMethods,
} from './src/reconciliation/engine.ts';
import { evaluateExpenseMatch } from './src/reconciliation/matching.ts';
import {
  AllocationMethod,
  AuthSession,
  HisaabWorkspaceState,
  SettlementCalculationResult,
  UserRole,
  VoiceConversationContext,
  VoiceLanguage,
} from './src/types/hisaab.ts';
import {
  buildPublicDemoParse,
  getVoiceProviderStatus,
  processVoiceConversation,
  synthesizeSpeechServerSide,
  transcribeAudioServerSide,
} from './server/voiceAssistant.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function isConfiguredEnvKey(value: string | undefined): value is string {
  const trimmed = String(value || '').trim();
  return Boolean(
    trimmed &&
      !trimmed.startsWith('MY_') &&
      !trimmed.toLowerCase().startsWith('your_')
  );
}

const ai = isConfiguredEnvKey(process.env.GEMINI_API_KEY)
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Persistent server-side state (seeded with Sakhi Udyog demonstration dataset on first boot)
const DATA_DIR = path.resolve(__dirname, '.data');
const STATE_FILE = path.join(DATA_DIR, 'workspace-state.json');

function loadPersistedWorkspaceState(): HisaabWorkspaceState {
  const seed = createInitialSeedState();
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return seed;
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    if (!raw.trim()) return seed;
    const parsed = JSON.parse(raw) as Partial<HisaabWorkspaceState>;
    if (!Array.isArray(parsed.groups) || !Array.isArray(parsed.orders) || !Array.isArray(parsed.members)) {
      return seed;
    }
    return {
      ...seed,
      ...parsed,
      settings: {
        ...seed.settings,
        ...(parsed.settings || {}),
      },
      orderSummaries: undefined,
    };
  } catch (err) {
    console.warn('Could not load persisted workspace state, falling back to seed:', err);
    return seed;
  }
}

function persistWorkspaceState(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STATE_FILE}.tmp`;
    const serializable: HisaabWorkspaceState = {
      ...workspaceState,
      orderSummaries: undefined,
    };
    fs.writeFileSync(tmpFile, JSON.stringify(serializable, null, 2), 'utf8');
    fs.renameSync(tmpFile, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist workspace state:', err);
  }
}

const workspaceState: HisaabWorkspaceState = loadPersistedWorkspaceState();
const processedMutationKeys = new Map<string, unknown>();

function getBhashiniStatus() {
  return getVoiceProviderStatus(ai);
}
workspaceState.settings.bhashiniConfigured = getBhashiniStatus().bhashiniConfigured;

// Signed Bearer Token Helpers (HMAC-SHA256)
function signSessionToken(payload: Omit<AuthSession, 'token'>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): AuthSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    return { ...parsed, token };
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  session?: AuthSession;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = header.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
  req.session = session;
  next();
}

function requireRoles(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.session.role)) {
      return res.status(403).json({
        error: `Access denied for role '${req.session.role}'. Required role: ${roles.join(' or ')}.`,
      });
    }
    next();
  };
}

function addAuditLog(
  session: AuthSession,
  action: string,
  targetId: string,
  summary: string
) {
  workspaceState.auditLogs.unshift({
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    actorRole: session.role,
    actorName: session.displayName,
    action,
    targetId,
    summary,
    createdAt: new Date().toISOString(),
  });
  persistWorkspaceState();
}

function buildOrderSummaries(memberIdFilter?: string): Record<string, SettlementCalculationResult> {
  const summaries: Record<string, SettlementCalculationResult> = {};
  for (const order of workspaceState.orders) {
    if (memberIdFilter && !order.associatedMemberIds.includes(memberIdFilter)) {
      continue;
    }
    const calc = calculateDeterministicSettlement({
      order,
      members: workspaceState.members,
      contributions: workspaceState.contributions,
      expenses: workspaceState.expenses,
      discrepancies: workspaceState.discrepancies,
      payments: workspaceState.payments,
      allocationMethod: order.approvedAllocationRule || 'quantity_based',
      existingStatus:
        order.reconciliationStatus === 'closed' || order.reconciliationStatus === 'reconciled'
          ? 'approved'
          : 'simulated',
    });
    summaries[order.id] = memberIdFilter
      ? {
          ...calc,
          memberLines: calc.memberLines.filter((l) => l.memberId === memberIdFilter),
        }
      : calc;
  }
  return summaries;
}

function filterStateForSession(session: AuthSession): HisaabWorkspaceState {
  if (session.role !== 'member') {
    return {
      ...workspaceState,
      orderSummaries: buildOrderSummaries(),
    };
  }
  // Members only see their own member record's sensitive fields, their own settlements/payments,
  // and their own contributions/expenses/discrepancies — never other members' private financial details.
  // Order-level totals remain consistent via buildOrderSummaries(memberId).
  const memberId = session.memberId || 'mem_priya';
  const myOrders = workspaceState.orders.filter((o) =>
    o.associatedMemberIds.includes(memberId)
  );
  const myOrderIds = new Set(myOrders.map((o) => o.id));

  return {
    ...workspaceState,
    members: workspaceState.members.map((m) =>
      m.id === memberId
        ? m
        : {
            ...m,
            phone: 'Restricted',
            upiHandle: 'Restricted',
          }
    ),
    orders: myOrders,
    orderItems: workspaceState.orderItems.filter((i) => myOrderIds.has(i.orderId)),
    contributions: workspaceState.contributions.filter(
      (c) => c.memberId === memberId
    ),
    confirmations: workspaceState.confirmations.filter(
      (c) => c.memberId === memberId
    ),
    expenses: workspaceState.expenses.filter((e) => e.memberId === memberId),
    evidence: workspaceState.evidence.filter((ev) =>
      workspaceState.expenses.some(
        (e) => e.id === ev.expenseId && e.memberId === memberId
      )
    ),
    matches: workspaceState.matches.filter((mt) =>
      workspaceState.expenses.some(
        (e) => e.id === mt.expenseId && e.memberId === memberId
      )
    ),
    discrepancies: workspaceState.discrepancies.filter(
      (d) => !d.memberId || d.memberId === memberId
    ),
    corrections: workspaceState.corrections.filter((c) => myOrderIds.has(c.orderId)),
    settlements: workspaceState.settlements.filter((s) => s.memberId === memberId),
    payments: workspaceState.payments.filter((p) => p.memberId === memberId),
    orderSummaries: buildOrderSummaries(memberId),
    notifications: workspaceState.notifications.filter(
      (n) => n.memberId === memberId || n.userId === session.userId
    ),
    voiceSessions: workspaceState.voiceSessions.filter(
      (v) => v.userId === session.userId || v.userId === memberId
    ),
    auditLogs: workspaceState.auditLogs.slice(0, 10),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '7mb' }));

  // Health & Provider Status
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'HisaabSaathi' });
  });

  app.get('/api/voice/provider-status', (_req, res) => {
    res.json(getBhashiniStatus());
  });

  // Public Voice Demo on Landing Page (non-sensitive illustrative simulation)
  app.post('/api/voice/public-demo', (req, res) => {
    const transcript = String(req.body?.transcript || '').slice(0, 400);
    const language = (req.body?.language || 'hi-IN') as VoiceLanguage;
    const parsed = buildPublicDemoParse(
      transcript,
      language,
      workspaceState.members,
      workspaceState.orders
    );
    res.json(parsed);
  });

  // Authentication Endpoints (Local Prototype Role Session + Google Firebase Link)
  app.post('/api/auth/login', (req, res) => {
    const { role, identifier, memberId, displayName, authMode } = req.body || {};
    const validRoles: UserRole[] = ['admin', 'treasurer', 'representative', 'member'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: 'Valid role selection is required.' });
    }

    let resolvedMemberId: string | undefined;
    let resolvedName = String(displayName || '').trim();

    if (role === 'member') {
      const m =
        workspaceState.members.find((mem) => mem.id === memberId) ||
        workspaceState.members[0];
      resolvedMemberId = m.id;
      resolvedName = resolvedName || `${m.name} (Member)`;
    } else if (role === 'treasurer') {
      resolvedName = resolvedName || 'Rekha (Treasurer)';
    } else if (role === 'representative') {
      resolvedName = resolvedName || 'Sunita (Group Representative)';
    } else {
      resolvedName = resolvedName || 'Ananya (Platform Admin)';
    }

    const sessionPayload: Omit<AuthSession, 'token'> = {
      role,
      userId:
        role === 'member'
          ? resolvedMemberId || 'mem_priya'
          : `usr_${role}_${crypto.createHash('sha1').update(String(identifier || role)).digest('hex').slice(0, 8)}`,
      displayName: resolvedName,
      email: typeof identifier === 'string' && identifier.includes('@') ? identifier : undefined,
      memberId: resolvedMemberId,
      groupId: 'grp_sakhi_udyog',
      authMode: authMode === 'firebase_google' ? 'firebase_google' : 'local_prototype',
    };

    const token = signSessionToken(sessionPayload);
    res.json({ ...sessionPayload, token });
  });

  app.get('/api/auth/session', requireAuth, (req: AuthedRequest, res) => {
    res.json(req.session);
  });

  // Workspace Snapshot (Role-filtered on backend)
  app.get('/api/workspace', requireAuth, (req: AuthedRequest, res) => {
    res.json(filterStateForSession(req.session!));
  });

  // Restricted Member Private Info Endpoint (for testing RBAC Test 10)
  app.get('/api/members/:memberId/private', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const { memberId } = req.params;
    if (
      session.role === 'member' &&
      session.memberId !== memberId
    ) {
      return res.status(403).json({
        error: 'Forbidden: Members cannot access private financial or contact details of other members.',
      });
    }
    const member = workspaceState.members.find((m) => m.id === memberId);
    if (!member) {
      return res.status(404).json({ error: 'Member not found.' });
    }
    const settlements = workspaceState.settlements.filter(
      (s) => s.memberId === memberId
    );
    res.json({ member, settlements });
  });

  // Groups & Members Management (Admin / Representative)
  app.post(
    '/api/groups',
    requireAuth,
    requireRoles('admin'),
    (req: AuthedRequest, res) => {
      const { name, location, registrationCode } = req.body || {};
      if (!name || String(name).trim().length < 2) {
        return res.status(400).json({ error: 'Group name is required.' });
      }
      const group = {
        id: `grp_${Date.now()}`,
        name: String(name).trim(),
        location: String(location || 'Maharashtra').trim(),
        registrationCode: String(registrationCode || `SHG-${Date.now().toString().slice(-4)}`),
        createdAt: new Date().toISOString(),
        isDemo: false,
      };
      workspaceState.groups.push(group);
      addAuditLog(req.session!, 'GROUP_CREATED', group.id, `Created producer group ${group.name}.`);
      res.status(201).json(group);
    }
  );

  app.post(
    '/api/members',
    requireAuth,
    requireRoles('admin', 'representative'),
    (req: AuthedRequest, res) => {
      const { name, role, phone, upiHandle, preferredLanguage, groupId } = req.body || {};
      if (!name || String(name).trim().length < 2) {
        return res.status(400).json({ error: 'Member name is required.' });
      }
      const member = {
        id: `mem_${Date.now()}`,
        groupId: groupId || 'grp_sakhi_udyog',
        name: String(name).trim(),
        role: (['member', 'representative', 'treasurer'].includes(role) ? role : 'member') as UserRole,
        phone: String(phone || '+91 98000 00000'),
        upiHandle: String(upiHandle || 'member@upi'),
        preferredLanguage: (preferredLanguage || 'hi-IN') as VoiceLanguage,
        status: 'active' as const,
      };
      workspaceState.members.push(member);
      addAuditLog(req.session!, 'MEMBER_ADDED', member.id, `Added member ${member.name} (${member.role}).`);
      res.status(201).json(member);
    }
  );

  // Orders Management (Representative / Admin)
  app.post(
    '/api/orders',
    requireAuth,
    requireRoles('admin', 'representative'),
    (req: AuthedRequest, res) => {
      const {
        orderCode,
        productName,
        customerRef,
        orderDate,
        deliveryDate,
        requiredQuantity,
        unit,
        agreedOrderValue,
        revenueReceived,
        idempotencyKey,
      } = req.body || {};

      if (idempotencyKey && processedMutationKeys.has(String(idempotencyKey))) {
        return res.status(409).json({
          error: 'Duplicate order creation prevented by idempotency check.',
          existing: processedMutationKeys.get(String(idempotencyKey)),
        });
      }

      if (!productName || Number(requiredQuantity) <= 0 || Number(agreedOrderValue) <= 0) {
        return res.status(400).json({
          error: 'Product name, positive quantity, and positive agreed order value are required.',
        });
      }

      const id = `ord_${Date.now()}`;
      const newOrder = {
        id,
        orderCode: String(orderCode || `HS-${Math.floor(100 + Math.random() * 899)}`),
        groupId: 'grp_sakhi_udyog',
        productName: String(productName).trim(),
        customerRef: String(customerRef || 'Direct Institutional Buyer'),
        orderDate: String(orderDate || new Date().toISOString().slice(0, 10)),
        deliveryDate: String(deliveryDate || new Date().toISOString().slice(0, 10)),
        requiredQuantity: Number(requiredQuantity),
        unit: String(unit || 'units'),
        agreedOrderValue: Number(agreedOrderValue),
        revenueReceived: Math.max(0, Number(revenueReceived || 0)),
        deliveryStatus: 'in_production' as const,
        reconciliationStatus: 'open' as const,
        associatedMemberIds: workspaceState.members.map((m) => m.id),
        isDemo: false,
      };
      workspaceState.orders.unshift(newOrder);
      workspaceState.orderItems.unshift({
        id: `item_${id}`,
        orderId: id,
        itemName: newOrder.productName,
        requiredQty: newOrder.requiredQuantity,
        producedQty: 0,
        acceptedQty: 0,
        rejectedQty: 0,
        deliveredQty: 0,
        unit: newOrder.unit,
      });
      if (idempotencyKey) processedMutationKeys.set(String(idempotencyKey), newOrder);
      addAuditLog(req.session!, 'ORDER_CREATED', id, `Created order ${newOrder.orderCode} (${newOrder.productName}).`);
      res.status(201).json(newOrder);
    }
  );

  app.patch(
    '/api/orders/:orderId',
    requireAuth,
    requireRoles('admin', 'representative'),
    (req: AuthedRequest, res) => {
      const { orderId } = req.params;
      const order = workspaceState.orders.find((o) => o.id === orderId);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      if (order.reconciliationStatus === 'closed') {
        return res.status(400).json({ error: 'Closed orders cannot be modified directly.' });
      }
      const {
        productName,
        customerRef,
        requiredQuantity,
        agreedOrderValue,
        revenueReceived,
        deliveryStatus,
      } = req.body || {};

      if (productName !== undefined && String(productName).trim()) {
        order.productName = String(productName).trim();
      }
      if (customerRef !== undefined && String(customerRef).trim()) {
        order.customerRef = String(customerRef).trim();
      }
      if (requiredQuantity !== undefined && Number(requiredQuantity) > 0) {
        order.requiredQuantity = Number(requiredQuantity);
      }
      if (agreedOrderValue !== undefined && Number(agreedOrderValue) > 0) {
        order.agreedOrderValue = Number(agreedOrderValue);
      }
      if (revenueReceived !== undefined && Number(revenueReceived) >= 0) {
        order.revenueReceived = Number(revenueReceived);
      }
      if (
        deliveryStatus &&
        ['pending', 'in_production', 'delivered', 'partial'].includes(deliveryStatus)
      ) {
        order.deliveryStatus = deliveryStatus;
      }

      addAuditLog(
        req.session!,
        'ORDER_UPDATED',
        order.id,
        `Updated order ${order.orderCode} (Agreed ₹${order.agreedOrderValue}, Received ₹${order.revenueReceived}).`
      );
      res.json(order);
    }
  );

  app.patch(
    '/api/orders/:orderId/traceability',
    requireAuth,
    requireRoles('admin', 'representative'),
    (req: AuthedRequest, res) => {
      const { orderId } = req.params;
      const item = workspaceState.orderItems.find((i) => i.orderId === orderId);
      if (!item) {
        return res.status(404).json({ error: 'Order traceability record not found.' });
      }
      const { producedQty, acceptedQty, rejectedQty, deliveredQty, notes } = req.body || {};
      const oldSummary = `Produced ${item.producedQty}, Accepted ${item.acceptedQty}, Delivered ${item.deliveredQty}`;
      item.producedQty = Math.max(0, Number(producedQty ?? item.producedQty));
      item.acceptedQty = Math.max(0, Number(acceptedQty ?? item.acceptedQty));
      item.rejectedQty = Math.max(0, Number(rejectedQty ?? item.rejectedQty));
      item.deliveredQty = Math.max(0, Number(deliveredQty ?? item.deliveredQty));
      if (notes !== undefined) item.notes = String(notes);

      const newSummary = `Produced ${item.producedQty}, Accepted ${item.acceptedQty}, Delivered ${item.deliveredQty}`;
      workspaceState.corrections.unshift({
        id: `corr_${Date.now()}`,
        orderId,
        recordType: 'order_quantity',
        recordId: item.id,
        oldValue: oldSummary,
        newValue: newSummary,
        reason: String(notes || 'Updated production and delivery verification counts.'),
        requestedBy: req.session!.displayName,
        approvedBy: req.session!.displayName,
        createdAt: new Date().toISOString(),
      });

      if (item.producedQty !== item.deliveredQty || item.rejectedQty > 0) {
        const existingQtyDisc = workspaceState.discrepancies.find(
          (d) => d.orderId === orderId && d.type === 'quantity_difference' && d.status === 'open'
        );
        if (!existingQtyDisc) {
          workspaceState.discrepancies.unshift({
            id: `disc_qty_${Date.now()}`,
            orderId,
            type: 'quantity_difference',
            severity: 'low',
            description: `Quantity difference recorded: ${item.producedQty} produced vs ${item.acceptedQty} accepted and ${item.deliveredQty} delivered (${item.rejectedQty} rejected).`,
            status: 'open',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
      addAuditLog(req.session!, 'TRACEABILITY_UPDATED', orderId, `Updated quantities for ${orderId}: ${newSummary}.`);
      res.json(item);
    }
  );

  // Contributions & Confirmations
  app.post('/api/contributions', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const {
      orderId,
      memberId,
      contributionType,
      quantity,
      unit,
      financialValue,
      voiceTranscript,
      idempotencyKey,
    } = req.body || {};

    if (idempotencyKey) {
      const dup = workspaceState.contributions.find(
        (c) => c.idempotencyKey === idempotencyKey
      );
      if (dup) {
        return res.status(409).json({
          error: 'Duplicate submission prevented by idempotency check.',
          existing: dup,
        });
      }
    }

    const targetMemberId =
      session.role === 'member' ? session.memberId || 'mem_priya' : memberId;
    const member = workspaceState.members.find((m) => m.id === targetMemberId);
    if (!member) {
      return res.status(400).json({ error: 'Valid member selection is required.' });
    }
    const order = workspaceState.orders.find((o) => o.id === orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.reconciliationStatus === 'closed') {
      return res.status(400).json({ error: 'Cannot add contributions to a closed order.' });
    }
    const qty = Number(quantity);
    const val = Number(financialValue || 0);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(val) || val < 0) {
      return res.status(400).json({ error: 'Quantity must be positive and value non-negative.' });
    }

    const newContribution = {
      id: `con_${Date.now()}`,
      orderId,
      memberId: member.id,
      memberName: member.name,
      contributionType: contributionType || 'production',
      quantity: qty,
      unit: String(unit || order.unit),
      financialValue: val,
      date: new Date().toISOString().slice(0, 10),
      voiceTranscript: voiceTranscript ? String(voiceTranscript) : undefined,
      confirmationStatus: 'pending' as const,
      idempotencyKey,
    };

    workspaceState.contributions.unshift(newContribution);
    addAuditLog(
      session,
      'CONTRIBUTION_RECORDED',
      newContribution.id,
      `Recorded ${qty} ${newContribution.unit} for ${member.name} on ${order.orderCode}.`
    );
    res.status(201).json(newContribution);
  });

  app.post('/api/contributions/:id/confirm', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const contrib = workspaceState.contributions.find((c) => c.id === req.params.id);
    if (!contrib) {
      return res.status(404).json({ error: 'Contribution not found.' });
    }
    if (session.role === 'member' && contrib.memberId !== session.memberId) {
      return res.status(403).json({ error: 'Members can only confirm or dispute their own contributions.' });
    }

    const { response, proposedCorrection } = req.body || {};
    if (!['confirmed', 'disputed', 'correction_requested'].includes(response)) {
      return res.status(400).json({ error: 'Invalid confirmation response.' });
    }

    const originalValue = `${contrib.quantity} ${contrib.unit} (₹${contrib.financialValue})`;
    contrib.confirmationStatus = response === 'confirmed' ? 'confirmed' : 'disputed';

    const conf = {
      id: `conf_${Date.now()}`,
      orderId: contrib.orderId,
      contributionId: contrib.id,
      memberId: contrib.memberId,
      memberName: contrib.memberName,
      originalValue,
      response,
      proposedCorrection: proposedCorrection ? String(proposedCorrection) : undefined,
      reviewStatus: response === 'confirmed' ? ('accepted' as const) : ('pending' as const),
      authorizedDecisionBy: response === 'confirmed' ? session.displayName : undefined,
      createdAt: new Date().toISOString(),
    };
    workspaceState.confirmations.unshift(conf);

    if (response !== 'confirmed') {
      workspaceState.discrepancies.unshift({
        id: `disc_conf_${Date.now()}`,
        orderId: contrib.orderId,
        memberId: contrib.memberId,
        memberName: contrib.memberName,
        contributionId: contrib.id,
        type: 'member_dispute',
        severity: 'medium',
        description: `${contrib.memberName} ${response === 'disputed' ? 'disputed' : 'requested correction for'} contribution (${originalValue}): ${proposedCorrection || 'Review requested.'}`,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    addAuditLog(
      session,
      `CONTRIBUTION_${response.toUpperCase()}`,
      contrib.id,
      `${contrib.memberName} marked contribution ${originalValue} as ${response}.`
    );
    res.json({ contribution: contrib, confirmation: conf });
  });

  // Expenses, Evidence OCR & Matching
  app.post('/api/expenses', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const {
      orderId,
      memberId,
      category,
      amount,
      spokenAmount,
      paymentMethod,
      transactionRef,
      explanation,
      idempotencyKey,
    } = req.body || {};

    if (idempotencyKey) {
      const dup = workspaceState.expenses.find(
        (e) => e.idempotencyKey === idempotencyKey
      );
      if (dup) {
        return res.status(409).json({
          error: 'Duplicate expense submission prevented by idempotency check.',
          existing: dup,
        });
      }
    }

    const order = workspaceState.orders.find((o) => o.id === orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.reconciliationStatus === 'closed') {
      return res.status(400).json({ error: 'Cannot add expenses to a closed order.' });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: 'Expense amount must be a positive number.' });
    }

    const resolvedMemberId =
      session.role === 'member' ? session.memberId || 'mem_priya' : memberId || 'mem_priya';
    const member = workspaceState.members.find((m) => m.id === resolvedMemberId);

    const newExpense = {
      id: `exp_${Date.now()}`,
      orderId,
      memberId: resolvedMemberId,
      memberName: member?.name || session.displayName,
      category: category || 'other_approved',
      amount: numericAmount,
      spokenAmount: spokenAmount !== undefined ? Number(spokenAmount) : undefined,
      date: new Date().toISOString().slice(0, 10),
      paymentMethod: paymentMethod || 'upi',
      transactionRef: transactionRef ? String(transactionRef) : undefined,
      explanation: String(explanation || ''),
      verificationStatus: 'unverified' as
        | 'verified'
        | 'unverified'
        | 'disputed'
        | 'duplicate_flagged',
      idempotencyKey,
    };

    const orderExpenses = workspaceState.expenses.filter((e) => e.orderId === orderId);
    const orderEvidence = workspaceState.evidence.filter((ev) => ev.orderId === orderId);

    workspaceState.expenses.unshift(newExpense);
    const match = evaluateExpenseMatch(
      newExpense,
      [newExpense, ...orderExpenses],
      orderEvidence
    );

    if (match.matchStatus === 'duplicate_candidate') {
      newExpense.verificationStatus = 'duplicate_flagged';
      workspaceState.discrepancies.unshift({
        id: `disc_dup_${Date.now()}`,
        orderId,
        memberId: newExpense.memberId,
        memberName: newExpense.memberName,
        expenseId: newExpense.id,
        type: 'duplicate_candidate',
        severity: 'high',
        description: match.notes,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else if (match.matchStatus === 'missing_evidence') {
      workspaceState.discrepancies.unshift({
        id: `disc_miss_${Date.now()}`,
        orderId,
        memberId: newExpense.memberId,
        memberName: newExpense.memberName,
        expenseId: newExpense.id,
        type: 'missing_receipt',
        severity: 'medium',
        description: `Expense of ₹${newExpense.amount} (${newExpense.category}) recorded without receipt.`,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    workspaceState.matches.unshift(match);
    addAuditLog(
      session,
      'EXPENSE_RECORDED',
      newExpense.id,
      `Recorded unverified expense ₹${newExpense.amount} (${newExpense.category}) on ${order.orderCode}.`
    );

    res.status(201).json({ expense: newExpense, match });
  });

  // Upload Receipt & Run Server OCR + Deterministic Matching
  app.post('/api/evidence/ocr', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const {
      orderId,
      expenseId,
      fileName,
      mimeType,
      base64Data,
      manualTestAmount,
      manualVendor,
    } = req.body || {};

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(mimeType)) {
      return res.status(400).json({
        error: 'Unsupported receipt file type. Allowed: JPEG, PNG, WEBP, PDF.',
      });
    }

    if (base64Data && Buffer.byteLength(String(base64Data), 'base64') > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File exceeds 5MB upload limit.' });
    }

    const expense = workspaceState.expenses.find((e) => e.id === expenseId && e.orderId === orderId);
    if (!expense) {
      return res.status(404).json({ error: 'Target expense record not found.' });
    }
    if (session.role === 'member' && expense.memberId !== session.memberId) {
      return res.status(403).json({ error: 'Members can only upload receipts for their own expenses.' });
    }

    let extractedAmount: number | undefined =
      manualTestAmount !== undefined && manualTestAmount !== ''
        ? Number(manualTestAmount)
        : undefined;
    let extractedVendor = String(manualVendor || 'Local Supplier');
    let extractedRef = `BILL-${Math.floor(1000 + Math.random() * 8999)}`;

    if (extractedAmount === undefined && base64Data && ai && mimeType.startsWith('image/')) {
      try {
        const cleanBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
        const ocrResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              {
                text: 'Extract the final total amount in INR, vendor name, and bill/invoice reference number from this receipt. Do not guess if unreadable.',
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                totalAmount: { type: Type.NUMBER },
                vendorName: { type: Type.STRING },
                referenceNo: { type: Type.STRING },
              },
            },
          },
        });
        const parsed = JSON.parse(ocrResp.text || '{}');
        if (typeof parsed.totalAmount === 'number' && parsed.totalAmount > 0) {
          extractedAmount = parsed.totalAmount;
        }
        if (parsed.vendorName) extractedVendor = parsed.vendorName;
        if (parsed.referenceNo) extractedRef = parsed.referenceNo;
      } catch (err) {
        console.error('Receipt OCR error:', err);
      }
    }

    let ocrNotice: string | undefined;
    if (extractedAmount === undefined && base64Data && !ai) {
      ocrNotice =
        'Gemini API key not set — assistive fallback amount used. Set GEMINI_API_KEY for live image OCR or enter Manual OCR Amount Override.';
    }

    if (extractedAmount === undefined) {
      extractedAmount = expense.amount;
    }

    const evRecord = {
      id: `ev_${Date.now()}`,
      orderId,
      expenseId,
      fileName: String(fileName || 'receipt_upload.jpg').slice(0, 200),
      mimeType,
      uploadedAt: new Date().toISOString(),
      ocrExtractedAmount: extractedAmount,
      ocrVendor: extractedVendor,
      ocrDate: expense.date,
      ocrReference: extractedRef,
    };

    workspaceState.evidence.unshift(evRecord);

    const orderExpenses = workspaceState.expenses.filter((e) => e.orderId === orderId);
    const orderEvidence = workspaceState.evidence.filter((ev) => ev.orderId === orderId);
    const match = evaluateExpenseMatch(expense, orderExpenses, orderEvidence);

    const existingMatchIdx = workspaceState.matches.findIndex(
      (m) => m.expenseId === expense.id
    );
    if (existingMatchIdx >= 0) {
      workspaceState.matches[existingMatchIdx] = match;
    } else {
      workspaceState.matches.unshift(match);
    }

    // Resolve missing_receipt discrepancy if evidence was uploaded, or flag mismatch
    const missingDisc = workspaceState.discrepancies.find(
      (d) => d.expenseId === expense.id && d.type === 'missing_receipt' && d.status === 'open'
    );
    if (missingDisc) {
      missingDisc.status = 'resolved';
      missingDisc.resolutionNote = `Receipt ${evRecord.fileName} uploaded.`;
      missingDisc.updatedAt = new Date().toISOString();
    }

    if (match.matchStatus === 'mismatch') {
      expense.verificationStatus = 'disputed';
      workspaceState.discrepancies.unshift({
        id: `disc_ocr_${Date.now()}`,
        orderId,
        memberId: expense.memberId,
        memberName: expense.memberName,
        expenseId: expense.id,
        type: 'amount_mismatch',
        severity: 'high',
        description: match.notes,
        status: 'open',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    addAuditLog(
      session,
      'EVIDENCE_UPLOADED',
      evRecord.id,
      `Uploaded ${evRecord.fileName} for expense ₹${expense.amount} (OCR extracted ₹${extractedAmount}, match: ${match.matchStatus}).`
    );

    res.status(201).json({ evidence: evRecord, match, ocrNotice });
  });

  // Verify or Correct Expense (Treasurer / Admin ONLY - preserves immutable Correction audit history)
  app.patch(
    '/api/expenses/:id/correct',
    requireAuth,
    requireRoles('treasurer', 'admin'),
    (req: AuthedRequest, res) => {
      const session = req.session!;
      const expense = workspaceState.expenses.find((e) => e.id === req.params.id);
      if (!expense) {
        return res.status(404).json({ error: 'Expense not found.' });
      }
      const { newAmount, newVerificationStatus, reason } = req.body || {};
      if (!reason || String(reason).trim().length < 3) {
        return res.status(400).json({ error: 'An explicit correction reason is required for the audit trail.' });
      }

      const oldVal = `₹${expense.amount} (${expense.verificationStatus})`;
      if (newAmount !== undefined) {
        const parsed = Number(newAmount);
        if (!Number.isFinite(parsed) || parsed <= 0) {
          return res.status(400).json({ error: 'Corrected amount must be positive.' });
        }
        expense.amount = parsed;
      }
      if (newVerificationStatus) {
        expense.verificationStatus = newVerificationStatus;
      }
      const newVal = `₹${expense.amount} (${expense.verificationStatus})`;

      const correction = {
        id: `corr_${Date.now()}`,
        orderId: expense.orderId,
        recordType: 'expense' as const,
        recordId: expense.id,
        oldValue: oldVal,
        newValue: newVal,
        reason: String(reason).trim(),
        requestedBy: expense.memberName,
        approvedBy: session.displayName,
        createdAt: new Date().toISOString(),
      };
      workspaceState.corrections.unshift(correction);

      // Re-evaluate transaction match
      const orderExpenses = workspaceState.expenses.filter((e) => e.orderId === expense.orderId);
      const orderEvidence = workspaceState.evidence.filter((ev) => ev.orderId === expense.orderId);
      const updatedMatch = evaluateExpenseMatch(expense, orderExpenses, orderEvidence);
      const idx = workspaceState.matches.findIndex((m) => m.expenseId === expense.id);
      if (idx >= 0) workspaceState.matches[idx] = updatedMatch;

      addAuditLog(
        session,
        'EXPENSE_CORRECTED',
        expense.id,
        `Corrected expense from ${oldVal} to ${newVal}: ${correction.reason}`
      );
      res.json({ expense, correction, match: updatedMatch });
    }
  );

  // Discrepancy Clarification & Resolution
  app.post('/api/discrepancies/:id/clarify', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const disc = workspaceState.discrepancies.find((d) => d.id === req.params.id);
    if (!disc) {
      return res.status(404).json({ error: 'Discrepancy not found.' });
    }
    if (session.role === 'member' && disc.memberId && disc.memberId !== session.memberId) {
      return res.status(403).json({ error: 'Cannot submit clarification on another member discrepancy.' });
    }
    const { clarificationNote } = req.body || {};
    if (!clarificationNote || String(clarificationNote).trim().length < 3) {
      return res.status(400).json({ error: 'Clarification note is required.' });
    }
    disc.clarificationNote = String(clarificationNote).trim();
    disc.status = 'clarification_submitted';
    disc.updatedAt = new Date().toISOString();
    addAuditLog(session, 'DISCREPANCY_CLARIFIED', disc.id, `Clarification added: ${disc.clarificationNote}`);
    res.json(disc);
  });

  app.post(
    '/api/discrepancies/:id/resolve',
    requireAuth,
    requireRoles('treasurer', 'representative', 'admin'),
    (req: AuthedRequest, res) => {
      const session = req.session!;
      const disc = workspaceState.discrepancies.find((d) => d.id === req.params.id);
      if (!disc) {
        return res.status(404).json({ error: 'Discrepancy not found.' });
      }
      const { status, resolutionNote } = req.body || {};
      if (status === 'open') {
        disc.status = 'open';
        disc.resolutionNote = String(
          resolutionNote || `Resolution rejected and reopened by ${session.displayName}.`
        );
        addAuditLog(
          session,
          'DISCREPANCY_REOPENED',
          disc.id,
          `Rejected resolution: ${disc.resolutionNote}`
        );
      } else {
        disc.status = status === 'dismissed' ? 'dismissed' : 'resolved';
        disc.resolutionNote = String(resolutionNote || `Resolved by ${session.displayName}.`);
        addAuditLog(session, 'DISCREPANCY_RESOLVED', disc.id, `${disc.status}: ${disc.resolutionNote}`);
      }
      disc.updatedAt = new Date().toISOString();
      res.json(disc);
    }
  );

  // Deterministic Settlement Simulator & Approval (Treasurer / Representative / Admin)
  app.post(
    '/api/reconciliation/simulate',
    requireAuth,
    requireRoles('treasurer', 'representative', 'admin'),
    (req: AuthedRequest, res) => {
      const { orderId, otherApprovedDeductions } = req.body || {};
      const order = workspaceState.orders.find((o) => o.id === orderId);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      try {
        const simulations = simulateAllAllocationMethods({
          order,
          members: workspaceState.members,
          contributions: workspaceState.contributions,
          expenses: workspaceState.expenses,
          discrepancies: workspaceState.discrepancies,
          payments: workspaceState.payments,
          otherApprovedDeductions: Number(otherApprovedDeductions || 0),
        });
        res.json(simulations);
      } catch (err: any) {
        res.status(400).json({ error: err.message || 'Calculation error.' });
      }
    }
  );

  app.post(
    '/api/settlements/:orderId/approve',
    requireAuth,
    requireRoles('treasurer', 'representative', 'admin'),
    (req: AuthedRequest, res) => {
      const session = req.session!;
      const { orderId } = req.params;
      const { allocationMethod, notes, closeOrder } = req.body || {};
      const order = workspaceState.orders.find((o) => o.id === orderId);
      if (!order) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const validMethods: AllocationMethod[] = [
        'equal',
        'quantity_based',
        'contribution_based',
        'custom_weighted',
      ];
      if (!validMethods.includes(allocationMethod)) {
        return res.status(400).json({ error: 'Must select an approved allocation method.' });
      }

      const result = calculateDeterministicSettlement({
        order,
        members: workspaceState.members,
        contributions: workspaceState.contributions,
        expenses: workspaceState.expenses,
        discrepancies: workspaceState.discrepancies,
        payments: workspaceState.payments,
        allocationMethod,
        existingStatus: 'approved',
      });

      // Replace simulated/prior settlement rows for this order
      workspaceState.settlements = [
        ...workspaceState.settlements.filter((s) => s.orderId !== orderId),
        ...result.memberLines,
      ];
      order.approvedAllocationRule = allocationMethod;
      order.reconciliationStatus = closeOrder ? 'closed' : 'reconciled';

      workspaceState.approvals.unshift({
        id: `app_${Date.now()}`,
        orderId,
        approvalType: closeOrder ? 'order_closure' : 'settlement_final',
        approvedByRole: session.role as 'admin' | 'treasurer' | 'representative',
        approvedByName: session.displayName,
        notes: String(notes || `Approved ${allocationMethod} settlement for ${order.orderCode}.`),
        createdAt: new Date().toISOString(),
      });

      addAuditLog(
        session,
        closeOrder ? 'ORDER_CLOSED' : 'SETTLEMENT_APPROVED',
        orderId,
        `Approved ${allocationMethod} settlement for ${order.orderCode} (Distributable ₹${result.distributableAmount}).`
      );
      res.json({ order, settlement: result });
    }
  );

  app.post(
    '/api/payments',
    requireAuth,
    requireRoles('treasurer', 'admin'),
    (req: AuthedRequest, res) => {
      const session = req.session!;
      const {
        orderId,
        settlementId,
        memberId,
        amount,
        method,
        reference,
        authorizedAdjustmentReason,
        idempotencyKey,
      } = req.body || {};
      if (idempotencyKey && processedMutationKeys.has(String(idempotencyKey))) {
        return res.status(409).json({
          error: 'Duplicate payment submission prevented by idempotency check.',
          existing: processedMutationKeys.get(String(idempotencyKey)),
        });
      }
      const settlement = workspaceState.settlements.find(
        (s) =>
          (settlementId ? s.id === settlementId : true) &&
          s.orderId === orderId &&
          s.memberId === memberId
      );
      if (!settlement) {
        return res.status(404).json({ error: 'Approved settlement record not found.' });
      }
      const payAmt = Number(amount);
      if (!Number.isFinite(payAmt) || payAmt <= 0) {
        return res.status(400).json({ error: 'Payment amount must be positive.' });
      }

      const exceedsApproved = payAmt > settlement.outstanding + 0.01;
      if (exceedsApproved) {
        const cleanReason = String(authorizedAdjustmentReason || '').trim();
        if (cleanReason.length < 5) {
          return res.status(400).json({
            error: `Payment ₹${payAmt} exceeds approved outstanding ₹${settlement.outstanding}. Provide an explicit authorised adjustment reason to proceed.`,
          });
        }
        const prevPayable = settlement.netPayable;
        settlement.netPayable = Number((settlement.alreadyPaid + payAmt).toFixed(2));
        workspaceState.corrections.unshift({
          id: `corr_pay_${Date.now()}`,
          orderId,
          recordType: 'expense',
          recordId: settlement.id,
          oldValue: `Approved Settlement ₹${prevPayable}`,
          newValue: `Adjusted Settlement ₹${settlement.netPayable}`,
          reason: `Authorised payment adjustment: ${cleanReason}`,
          requestedBy: session.displayName,
          approvedBy: session.displayName,
          createdAt: new Date().toISOString(),
        });
      }

      const payment = {
        id: `pay_${Date.now()}`,
        orderId,
        settlementId: settlement.id,
        memberId,
        memberName: settlement.memberName,
        amount: payAmt,
        method: method || 'upi',
        reference: String(reference || `UPI-${Date.now().toString().slice(-6)}`),
        paidAt: new Date().toISOString(),
      };
      workspaceState.payments.unshift(payment);
      settlement.alreadyPaid = Number((settlement.alreadyPaid + payAmt).toFixed(2));
      settlement.outstanding = Number(
        Math.max(0, settlement.netPayable - settlement.alreadyPaid).toFixed(2)
      );
      settlement.status = settlement.outstanding <= 0 ? 'paid' : 'partially_paid';

      if (idempotencyKey) {
        processedMutationKeys.set(String(idempotencyKey), { payment, settlement });
      }

      addAuditLog(
        session,
        'PAYMENT_RECORDED',
        payment.id,
        `Recorded payout ₹${payAmt} to ${settlement.memberName} (${payment.reference}).`
      );
      res.status(201).json({ payment, settlement });
    }
  );

  // Unified Role-Scoped Multi-Turn Voice Assistant Conversation Endpoint
  app.post('/api/voice/converse', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const { transcript, language, context } = req.body || {};
    const cleanTranscript = String(transcript || '').trim();
    const lang = (language || 'hi-IN') as VoiceLanguage;

    if (!cleanTranscript) {
      return res.status(400).json({ error: 'Empty transcript received. Please speak or type clearly.' });
    }

    const scopedWorkspace = filterStateForSession(session);
    const response = await processVoiceConversation({
      transcript: cleanTranscript,
      language: lang,
      session,
      workspace: workspaceState,
      scopedWorkspace,
      context: (context || {}) as VoiceConversationContext,
      ai,
    });

    workspaceState.voiceSessions.unshift({
      id: `vs_${Date.now()}`,
      userId: session.userId,
      language: lang,
      provider: getBhashiniStatus().activeProvider,
      transcript: cleanTranscript,
      intent: response.intent,
      confirmed: false,
      createdAt: new Date().toISOString(),
    });
    persistWorkspaceState();

    res.json(response);
  });

  // Server-Side Audio Transcription (BHASHINI / Google Cloud Speech / Gemini Audio)
  app.post('/api/voice/transcribe', requireAuth, async (req: AuthedRequest, res) => {
    const { audioBase64, mimeType, language } = req.body || {};
    const lang = (language || 'hi-IN') as VoiceLanguage;
    try {
      const result = await transcribeAudioServerSide({
        audioBase64: String(audioBase64 || ''),
        mimeType: String(mimeType || 'audio/webm'),
        language: lang,
        ai,
      });
      res.json(result);
    } catch (err: any) {
      const status = err?.statusCode || 400;
      res.status(status).json({
        configured: status !== 503,
        error: err?.message || 'Unable to transcribe audio recording.',
      });
    }
  });

  // Server-Side Text-to-Speech (Gemini TTS when configured, honest fallback indicator otherwise)
  app.post('/api/voice/tts', requireAuth, async (req: AuthedRequest, res) => {
    const { text, language } = req.body || {};
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      return res.status(400).json({ error: 'Text is required for speech output.' });
    }
    try {
      const tts = await synthesizeSpeechServerSide({
        text: cleanText,
        language: (language || 'hi-IN') as VoiceLanguage,
        ai,
      });
      res.json(tts);
    } catch (err: any) {
      res.json({
        configured: false,
        provider: 'Browser SpeechSynthesis Fallback',
        error: err?.message,
      });
    }
  });

  // Mark a confirmed voice mutation in session log
  app.post('/api/voice/confirm-log', requireAuth, (req: AuthedRequest, res) => {
    const session = req.session!;
    const latest = workspaceState.voiceSessions.find((v) => v.userId === session.userId);
    if (latest) {
      latest.confirmed = true;
      persistWorkspaceState();
    }
    res.json({ ok: true });
  });

  // Legacy-compatible Voice Assistant Parse & Explain Endpoints
  app.post('/api/voice/parse', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const { transcript, language, context } = req.body || {};
    const cleanTranscript = String(transcript || '').trim();
    const lang = (language || 'hi-IN') as VoiceLanguage;

    if (!cleanTranscript) {
      return res.status(400).json({ error: 'Empty transcript received. Please repeat clearly.' });
    }

    const scopedWorkspace = filterStateForSession(session);
    const result = await processVoiceConversation({
      transcript: cleanTranscript,
      language: lang,
      session,
      workspace: workspaceState,
      scopedWorkspace,
      context: (context || {}) as VoiceConversationContext,
      ai,
    });

    workspaceState.voiceSessions.unshift({
      id: `vs_${Date.now()}`,
      userId: session.userId,
      language: lang,
      provider: getBhashiniStatus().activeProvider,
      transcript: cleanTranscript,
      intent: result.intent || 'unclear',
      confirmed: false,
      createdAt: new Date().toISOString(),
    });
    persistWorkspaceState();

    res.json({
      ...result.extracted,
      intent: result.intent,
      confidence: result.confidence,
      needsClarification: result.needsClarification,
      clarificationPrompt: result.clarificationPrompt,
      readbackConfirmation: result.readbackConfirmation,
      spokenReply: result.spokenReply,
      requiresConfirmation: result.requiresConfirmation,
      authorized: result.authorized,
      draft: result.draft,
      facts: result.facts,
      context: result.context,
    });
  });

  app.post('/api/voice/explain', requireAuth, async (req: AuthedRequest, res) => {
    const session = req.session!;
    const { question, orderId, language } = req.body || {};
    const lang = (language || 'hi-IN') as VoiceLanguage;
    const scopedWorkspace = filterStateForSession(session);
    const order =
      scopedWorkspace.orders.find((o) => o.id === orderId) || scopedWorkspace.orders[0];

    if (!order) {
      return res.status(404).json({ error: 'No authorised order found.' });
    }

    if (session.role === 'member' && req.body?.memberId && req.body.memberId !== session.memberId) {
      return res.status(403).json({ error: 'Members can only query their own settlement.' });
    }

    const targetMemberId =
      session.role === 'member'
        ? session.memberId || 'mem_priya'
        : req.body?.memberId || 'mem_priya';

    const calc = calculateDeterministicSettlement({
      order,
      members: workspaceState.members,
      contributions: workspaceState.contributions,
      expenses: workspaceState.expenses,
      discrepancies: workspaceState.discrepancies,
      payments: workspaceState.payments,
      allocationMethod: order.approvedAllocationRule || 'quantity_based',
      existingStatus:
        order.reconciliationStatus === 'closed' || order.reconciliationStatus === 'reconciled'
          ? 'approved'
          : 'simulated',
    });

    const myLine = calc.memberLines.find((l) => l.memberId === targetMemberId);
    const myContribs = workspaceState.contributions.filter(
      (c) => c.orderId === order.id && c.memberId === targetMemberId
    );
    const openDiscs = workspaceState.discrepancies.filter(
      (d) => d.orderId === order.id && d.status === 'open'
    );

    const facts = {
      orderCode: order.orderCode,
      productName: order.productName,
      revenueReceived: calc.revenueReceived,
      verifiedExpenses: calc.verifiedExpensesTotal,
      unverifiedExpenses: calc.unverifiedExpensesTotal,
      distributableAmount: calc.distributableAmount,
      allocationMethod: calc.allocationMethod,
      memberName: myLine?.memberName || session.displayName,
      memberConfirmedQty: myLine?.confirmedQuantity || 0,
      memberNetShare: myLine?.netPayable || 0,
      alreadyPaid: myLine?.alreadyPaid || 0,
      outstanding: myLine?.outstanding || 0,
      openDiscrepancyCount: openDiscs.length,
      contributionsCount: myContribs.length,
    };

    let spokenReply = '';
    if (ai) {
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Question: "${String(question || 'Explain my settlement')}". Preferred language: ${lang}. Authorised verified facts (DO NOT alter any number): ${JSON.stringify(facts)}`,
          config: {
            systemInstruction:
              'You are HisaabSaathi voice assistant explaining verified SHG order finances clearly in 2-3 short, warm sentences. Never recalculate or invent numbers—only quote the exact numbers from the authorised facts object. Mention if any expenses or discrepancies are still under review.',
          },
        });
        spokenReply = (resp.text || '').trim();
      } catch (err) {
        console.error('Gemini voice explain fallback:', err);
      }
    }

    if (!spokenReply) {
      spokenReply =
        lang === 'mr-IN'
          ? `ऑर्डर ${facts.orderCode} मध्ये एकूण मिळालेली रक्कम ₹${facts.revenueReceived} आहे आणि प्रमाणित खर्च ₹${facts.verifiedExpenses} आहेत. शिल्लक ₹${facts.distributableAmount} मधून ${facts.memberName} यांचा हिस्सा ₹${facts.memberNetShare} आहे (${facts.alreadyPaid} भरले, ₹${facts.outstanding} बाकी). ${facts.openDiscrepancyCount > 0 ? `${facts.openDiscrepancyCount} नोंदी तपासणीखाली आहेत.` : 'सर्व नोंदी तपासल्या आहेत.'}`
          : `Order ${facts.orderCode} mein total ₹${facts.revenueReceived} receive hue aur ₹${facts.verifiedExpenses} verified kharch hue. Bache hue ₹${facts.distributableAmount} mein se ${facts.memberName} ka hissa ₹${facts.memberNetShare} hai (₹${facts.alreadyPaid} paid, ₹${facts.outstanding} pending). ${facts.openDiscrepancyCount > 0 ? `${facts.openDiscrepancyCount} items abhi review mein hain.` : 'Sabhi entries verified hain.'}`;
    }

    res.json({ spokenReply, facts });
  });

  // Admin Settings Update
  app.patch(
    '/api/settings',
    requireAuth,
    requireRoles('admin'),
    (req: AuthedRequest, res) => {
      const { defaultLanguage, requireReceiptForAboveAmount } = req.body || {};
      if (defaultLanguage) workspaceState.settings.defaultLanguage = defaultLanguage;
      if (requireReceiptForAboveAmount !== undefined) {
        workspaceState.settings.requireReceiptForAboveAmount = Math.max(
          0,
          Number(requireReceiptForAboveAmount)
        );
      }
      addAuditLog(
        req.session!,
        'SETTINGS_UPDATED',
        'settings',
        `Updated default language to ${workspaceState.settings.defaultLanguage}.`
      );
      res.json(workspaceState.settings);
    }
  );

  // Vite Dev Middleware or Production Static Serving
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HisaabSaathi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
