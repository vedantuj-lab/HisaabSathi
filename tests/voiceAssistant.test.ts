import assert from 'node:assert/strict';
import { createInitialSeedState } from '../src/data/seedData.ts';
import {
  extractSpokenNumbers,
  getVoiceProviderStatus,
  processVoiceConversation,
} from '../server/voiceAssistant.ts';
import { AuthSession, HisaabWorkspaceState } from '../src/types/hisaab.ts';

function filterForTestMember(
  state: HisaabWorkspaceState,
  memberId: string
): HisaabWorkspaceState {
  const myOrders = state.orders.filter((o) => o.associatedMemberIds.includes(memberId));
  const myOrderIds = new Set(myOrders.map((o) => o.id));
  return {
    ...state,
    orders: myOrders,
    orderItems: state.orderItems.filter((i) => myOrderIds.has(i.orderId)),
    contributions: state.contributions.filter((c) => c.memberId === memberId),
    confirmations: state.confirmations.filter((c) => c.memberId === memberId),
    expenses: state.expenses.filter((e) => e.memberId === memberId),
    evidence: state.evidence.filter((ev) =>
      state.expenses.some((e) => e.id === ev.expenseId && e.memberId === memberId)
    ),
    matches: state.matches.filter((mt) =>
      state.expenses.some((e) => e.id === mt.expenseId && e.memberId === memberId)
    ),
    discrepancies: state.discrepancies.filter((d) => !d.memberId || d.memberId === memberId),
    corrections: state.corrections.filter((c) => myOrderIds.has(c.orderId)),
    settlements: state.settlements.filter((s) => s.memberId === memberId),
    payments: state.payments.filter((p) => p.memberId === memberId),
  };
}

const sessions: Record<'admin' | 'treasurer' | 'representative' | 'member', AuthSession> = {
  admin: {
    token: 't_admin',
    role: 'admin',
    userId: 'usr_admin',
    displayName: 'Ananya (Admin)',
    groupId: 'grp_sakhi_udyog',
    authMode: 'local_prototype',
  },
  treasurer: {
    token: 't_treasurer',
    role: 'treasurer',
    userId: 'usr_treasurer',
    displayName: 'Rekha (Treasurer)',
    groupId: 'grp_sakhi_udyog',
    authMode: 'local_prototype',
  },
  representative: {
    token: 't_rep',
    role: 'representative',
    userId: 'usr_rep',
    displayName: 'Sunita (Group Rep)',
    groupId: 'grp_sakhi_udyog',
    authMode: 'local_prototype',
  },
  member: {
    token: 't_priya',
    role: 'member',
    userId: 'mem_priya',
    memberId: 'mem_priya',
    displayName: 'Priya',
    groupId: 'grp_sakhi_udyog',
    authMode: 'local_prototype',
  },
};

async function runTests() {
  const workspace = createInitialSeedState();
  const memberScoped = filterForTestMember(workspace, 'mem_priya');

  // 1. Spoken number parsing & order ID isolation
  assert.deepEqual(extractSpokenNumbers('Order HS-024 mein 500 rupay transport kharch hua'), [500]);
  assert.deepEqual(extractSpokenNumbers('HS-024 mein paanch sau rupay kharch hue'), [500]);
  assert.deepEqual(extractSpokenNumbers('Priya ko 2,000 rupaye payment kiya'), [2000]);
  assert.deepEqual(extractSpokenNumbers('HS-024 मध्ये पाचशे रुपये खर्च'), [500]);
  assert.deepEqual(extractSpokenNumbers('do hazaar paanch sau rupay'), [2500]);
  assert.deepEqual(extractSpokenNumbers('asshi packets'), [80]);

  // 2. Unclear / short input
  const unclear = await processVoiceConversation({
    transcript: 'hi',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(unclear.intent, 'unclear');
  assert.equal(unclear.needsClarification, true);
  assert.equal(unclear.requiresConfirmation, false);

  // 3. Missing order must NOT guess HS-024; turn 2 fills order into draft
  const missingOrderTurn1 = await processVoiceConversation({
    transcript: 'Maine 500 rupaye kharch kiye.',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(missingOrderTurn1.intent, 'record_expense');
  assert.equal(missingOrderTurn1.needsClarification, true);
  assert.equal(missingOrderTurn1.requiresConfirmation, false);
  assert.equal(missingOrderTurn1.extracted.amount, 500);
  assert.equal(missingOrderTurn1.extracted.orderCode, null);

  const missingOrderTurn2 = await processVoiceConversation({
    transcript: 'HS-024',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    context: missingOrderTurn1.context,
    ai: null,
  });
  assert.equal(missingOrderTurn2.intent, 'record_expense');
  assert.equal(missingOrderTurn2.requiresConfirmation, true);
  assert.equal(missingOrderTurn2.draft?.orderCode, 'HS-024');
  assert.equal(missingOrderTurn2.draft?.amount, 500);

  // 4. Context-aware multi-turn query ("HS-024 mein kya discrepancy hai?" -> "Ismein packaging expense kitna tha?")
  const discTurn1 = await processVoiceConversation({
    transcript: 'HS-024 mein kya discrepancy hai?',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(discTurn1.intent, 'query_discrepancies');
  assert.equal(discTurn1.context.lastOrderCode, 'HS-024');
  assert.ok(Number(discTurn1.facts?.openDiscrepancyCount) >= 3);

  const packTurn2 = await processVoiceConversation({
    transcript: 'Ismein packaging expense kitna tha?',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    context: discTurn1.context,
    ai: null,
  });
  assert.equal(packTurn2.intent, 'query_expenses');
  assert.equal(packTurn2.facts?.orderCode, 'HS-024');
  assert.equal(packTurn2.facts?.verifiedSum, 1500);
  assert.equal(packTurn2.facts?.nonVerifiedSum, 750);

  // 5. Treasurer queries
  const unverified = await processVoiceConversation({
    transcript: 'Kaunse expenses abhi verify nahi hue hain?',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(unverified.intent, 'query_unverified_expenses');
  assert.equal(unverified.facts?.unverifiedCount, 3);
  assert.equal(unverified.facts?.unverifiedTotal, 1700);

  const revenue = await processVoiceConversation({
    transcript: 'Abhi tak kitna payment receive hua hai?',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(revenue.intent, 'query_revenue');
  assert.equal(revenue.facts?.totalReceived, 47000);
  assert.equal(revenue.facts?.totalAgreed, 53000);

  const receiptOcr = await processVoiceConversation({
    transcript: 'HS-024 order ki receipt mein kitna amount dikh raha hai?',
    language: 'hinglish',
    session: sessions.treasurer,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(receiptOcr.intent, 'query_receipts');
  assert.equal(receiptOcr.facts?.orderCode, 'HS-024');

  // 6. Representative contribution, production, delivery & order creation slot-fill
  const repContrib = await processVoiceConversation({
    transcript: 'Neha ne order HS-024 ke liye 40 packets banaye.',
    language: 'hinglish',
    session: sessions.representative,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(repContrib.intent, 'record_contribution');
  assert.equal(repContrib.requiresConfirmation, true);
  assert.equal(repContrib.draft?.memberName, 'Neha');
  assert.equal(repContrib.draft?.quantity, 40);
  assert.equal(repContrib.draft?.unit, 'packets');

  const repProd = await processVoiceConversation({
    transcript: 'Order HS-024 mein kitne packets produce hue?',
    language: 'hinglish',
    session: sessions.representative,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(repProd.intent, 'query_production');
  assert.equal(repProd.facts?.producedQty, 205);

  const repDeliv = await processVoiceConversation({
    transcript: 'Order HS-024 mein kitne packets deliver ho chuke hain?',
    language: 'hinglish',
    session: sessions.representative,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(repDeliv.intent, 'query_delivery');
  assert.equal(repDeliv.facts?.deliveredQty, 196);

  const createOrderTurn1 = await processVoiceConversation({
    transcript: 'Ek naya collective order create karna hai.',
    language: 'hinglish',
    session: sessions.representative,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(createOrderTurn1.intent, 'create_order');
  assert.equal(createOrderTurn1.needsClarification, true);

  const createOrderTurn2 = await processVoiceConversation({
    transcript: 'Turmeric Pickle Jars 150 jars 18000',
    language: 'hinglish',
    session: sessions.representative,
    workspace,
    scopedWorkspace: workspace,
    context: createOrderTurn1.context,
    ai: null,
  });
  assert.equal(createOrderTurn2.intent, 'create_order');
  assert.equal(createOrderTurn2.requiresConfirmation, true);
  assert.equal(createOrderTurn2.draft?.productName, 'Turmeric Pickle Jars');
  assert.equal(createOrderTurn2.draft?.quantity, 150);
  assert.equal(createOrderTurn2.draft?.agreedOrderValue, 18000);

  // 7. Member contribution, dispute correction & settlement queries
  const memContrib = await processVoiceConversation({
    transcript: 'Maine order HS-024 ke liye 80 packets banaye.',
    language: 'hinglish',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memContrib.intent, 'record_contribution');
  assert.equal(memContrib.requiresConfirmation, true);
  assert.equal(memContrib.draft?.memberId, 'mem_priya');
  assert.equal(memContrib.draft?.quantity, 80);

  const memDispute = await processVoiceConversation({
    transcript: 'Yeh quantity galat hai. Maine 80 nahi, 70 packets banaye the.',
    language: 'hinglish',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memDispute.intent, 'dispute_contribution');
  assert.equal(memDispute.requiresConfirmation, true);
  assert.equal(memDispute.draft?.quantity, 70);

  const memSettlement = await processVoiceConversation({
    transcript: 'HS-024 mein mujhe kitna payment milega?',
    language: 'hi-IN',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memSettlement.intent, 'explain_settlement');
  assert.equal(memSettlement.facts?.revenueReceived, 20000);
  assert.equal(memSettlement.facts?.verifiedExpenses, 8000);
  assert.equal(memSettlement.facts?.distributableAmount, 12000);

  // 8. Admin queries + honest provider status
  const adminGroups = await processVoiceConversation({
    transcript: 'Kitne producer groups registered hain?',
    language: 'hinglish',
    session: sessions.admin,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(adminGroups.intent, 'query_groups');
  assert.equal(adminGroups.facts?.groupCount, 1);

  const adminMembers = await processVoiceConversation({
    transcript: 'Kitne members active hain?',
    language: 'hinglish',
    session: sessions.admin,
    workspace,
    scopedWorkspace: workspace,
    ai: null,
  });
  assert.equal(adminMembers.intent, 'query_members');
  assert.equal(adminMembers.facts?.activeMemberCount, 5);

  const providerStatus = getVoiceProviderStatus(null);
  assert.equal(providerStatus.bhashiniConfigured, false);
  assert.equal(providerStatus.geminiAvailable, false);
  assert.equal(providerStatus.googleSpeechConfigured, false);

  // 9. Strict Role-Based Authorization blocks
  const memberTriesPayment = await processVoiceConversation({
    transcript: 'Priya ko approved settlement mein se 2,000 rupaye payment kiya.',
    language: 'hinglish',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memberTriesPayment.authorized, false);
  assert.equal(memberTriesPayment.requiresConfirmation, false);

  const memberTriesOtherMember = await processVoiceConversation({
    transcript: 'Neha ko HS-024 mein kitna payment milega?',
    language: 'hinglish',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memberTriesOtherMember.authorized, false);

  const memberTriesCreateOrder = await processVoiceConversation({
    transcript: 'Ek naya collective order create karna hai.',
    language: 'hinglish',
    session: sessions.member,
    workspace,
    scopedWorkspace: memberScoped,
    ai: null,
  });
  assert.equal(memberTriesCreateOrder.authorized, false);

  console.log('All Voice Assistant NLU, Context, RBAC & Multi-Role tests PASSED.');
}

runTests();
