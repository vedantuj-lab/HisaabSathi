import {
  EvidenceRecord,
  ExpenseRecord,
  MatchStatus,
  TransactionMatch,
} from '../types/hisaab.ts';

export function evaluateExpenseMatch(
  expense: ExpenseRecord,
  orderExpenses: ExpenseRecord[],
  orderEvidence: EvidenceRecord[]
): TransactionMatch {
  const linkedEvidence = orderEvidence.filter((ev) => ev.expenseId === expense.id);

  // Check duplicate candidate across sibling expenses in same order
  const duplicateSibling = orderExpenses.find(
    (other) =>
      other.id !== expense.id &&
      other.amount === expense.amount &&
      other.category === expense.category &&
      other.date === expense.date
  );

  if (duplicateSibling || expense.verificationStatus === 'duplicate_flagged') {
    return {
      id: `match_${expense.id}`,
      orderId: expense.orderId,
      expenseId: expense.id,
      matchStatus: 'duplicate_candidate',
      varianceAmount: 0,
      notes: `Potential duplicate of expense ${duplicateSibling?.id ?? expense.id} (₹${expense.amount} · ${expense.category} on ${expense.date}). Human review required.`,
      updatedAt: new Date().toISOString(),
    };
  }

  if (linkedEvidence.length === 0) {
    return {
      id: `match_${expense.id}`,
      orderId: expense.orderId,
      expenseId: expense.id,
      matchStatus: 'missing_evidence',
      varianceAmount: expense.amount,
      notes: 'No supporting receipt or invoice uploaded yet.',
      updatedAt: new Date().toISOString(),
    };
  }

  const latestEvidence = linkedEvidence[linkedEvidence.length - 1];
  const ocrAmount = latestEvidence.ocrExtractedAmount;
  const spokenAmount = expense.spokenAmount;

  let matchStatus: MatchStatus = 'awaiting_review';
  let varianceAmount = 0;
  const notesParts: string[] = [];

  if (typeof ocrAmount === 'number') {
    const diff = Number((expense.amount - ocrAmount).toFixed(2));
    if (Math.abs(diff) > 0.01) {
      matchStatus = 'mismatch';
      varianceAmount = diff;
      notesParts.push(
        `Entered amount ₹${expense.amount} differs from OCR-extracted receipt amount ₹${ocrAmount} (variance ₹${diff}).`
      );
    } else if (
      typeof spokenAmount === 'number' &&
      Math.abs(spokenAmount - expense.amount) > 0.01
    ) {
      matchStatus = 'mismatch';
      varianceAmount = Number((spokenAmount - expense.amount).toFixed(2));
      notesParts.push(
        `Spoken amount ₹${spokenAmount} differs from entered amount ₹${expense.amount}.`
      );
    } else {
      matchStatus =
        expense.verificationStatus === 'verified' ? 'matched' : 'awaiting_review';
      notesParts.push(
        `Receipt ${latestEvidence.fileName} OCR amount ₹${ocrAmount} aligns with entered amount ₹${expense.amount}. Note: OCR assists comparison only; treasurer approval confirms verification.`
      );
    }
  } else {
    matchStatus = 'unmatched';
    notesParts.push('Receipt attached, awaiting OCR extraction or manual review.');
  }

  return {
    id: `match_${expense.id}`,
    orderId: expense.orderId,
    expenseId: expense.id,
    matchStatus,
    varianceAmount,
    notes: notesParts.join(' '),
    updatedAt: new Date().toISOString(),
  };
}
