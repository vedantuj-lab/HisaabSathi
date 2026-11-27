import assert from 'node:assert/strict';
import { createInitialSeedState } from '../src/data/seedData.ts';
import {
  calculateDeterministicSettlement,
  simulateAllAllocationMethods,
} from '../src/reconciliation/engine.ts';
import { evaluateExpenseMatch } from '../src/reconciliation/matching.ts';

function runTests() {
  const seed = createInitialSeedState();
  const hs024 = seed.orders.find((o) => o.orderCode === 'HS-024');
  assert.ok(hs024, 'HS-024 demo order must exist');

  // 1. Deterministic calculation for HS-024: ₹20,000 revenue - ₹8,000 verified = ₹12,000
  const sim = simulateAllAllocationMethods({
    order: hs024,
    members: seed.members,
    contributions: seed.contributions,
    expenses: seed.expenses,
    discrepancies: seed.discrepancies,
    payments: seed.payments,
  });

  for (const method of [
    'equal',
    'quantity_based',
    'contribution_based',
    'custom_weighted',
  ] as const) {
    const res = sim[method];
    assert.equal(res.revenueReceived, 20000);
    assert.equal(res.verifiedExpensesTotal, 8000);
    assert.equal(res.distributableAmount, 12000);
    assert.equal(res.totalAllocated, 12000);
    assert.equal(res.isNegativeNet, false);
    assert.equal(res.memberLines.length, 5);
  }

  // Equal split across 5 members must yield ₹2,400 each
  for (const line of sim.equal.memberLines) {
    assert.equal(line.netPayable, 2400);
  }

  // 2. Negative net settlement handling when verified expenses exceed revenue
  const negResult = calculateDeterministicSettlement({
    order: { ...hs024, revenueReceived: 5000 },
    members: seed.members,
    contributions: seed.contributions,
    expenses: seed.expenses,
    discrepancies: seed.discrepancies,
    payments: [],
    allocationMethod: 'equal',
  });
  assert.equal(negResult.distributableAmount, -3000);
  assert.equal(negResult.isNegativeNet, true);

  // 3. Deterministic Evidence Matching checks
  const hs024Expenses = seed.expenses.filter((e) => e.orderId === hs024.id);
  const hs024Evidence = seed.evidence.filter((ev) => ev.orderId === hs024.id);
  const matchStatuses = hs024Expenses.map(
    (e) => evaluateExpenseMatch(e, hs024Expenses, hs024Evidence).matchStatus
  );

  assert.ok(matchStatuses.includes('matched'), 'Must detect matched receipt');
  assert.ok(matchStatuses.includes('mismatch'), 'Must detect OCR vs entered amount mismatch');
  assert.ok(matchStatuses.includes('missing_evidence'), 'Must detect missing receipt');
  assert.ok(
    matchStatuses.includes('duplicate_candidate'),
    'Must detect duplicate candidate expense'
  );

  console.log('All deterministic reconciliation and matching tests passed.');
}

runTests();
