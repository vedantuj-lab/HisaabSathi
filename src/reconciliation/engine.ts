import {
  AllocationMethod,
  CollectiveOrder,
  DiscrepancyRecord,
  ExpenseRecord,
  GroupMember,
  MemberContribution,
  MemberSettlementLine,
  PaymentRecord,
  SettlementCalculationResult,
} from '../types/hisaab.ts';

function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new Error('Invalid monetary amount: non-finite number.');
  }
  return Math.round(rupees * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export interface CalculateSettlementInput {
  order: CollectiveOrder;
  members: GroupMember[];
  contributions: MemberContribution[];
  expenses: ExpenseRecord[];
  discrepancies: DiscrepancyRecord[];
  payments: PaymentRecord[];
  allocationMethod: AllocationMethod;
  otherApprovedDeductions?: number;
  existingStatus?: 'simulated' | 'approved' | 'partially_paid' | 'paid';
}

export function calculateDeterministicSettlement(
  input: CalculateSettlementInput
): SettlementCalculationResult {
  const {
    order,
    members,
    contributions,
    expenses,
    discrepancies,
    payments,
    allocationMethod,
    otherApprovedDeductions = 0,
    existingStatus = 'simulated',
  } = input;

  if (order.revenueReceived < 0) {
    throw new Error('Revenue received cannot be negative.');
  }
  if (otherApprovedDeductions < 0) {
    throw new Error('Approved deductions cannot be negative.');
  }

  const orderExpenses = expenses.filter((e) => e.orderId === order.id);
  const verifiedExpenses = orderExpenses.filter(
    (e) => e.verificationStatus === 'verified'
  );
  const unverifiedExpenses = orderExpenses.filter(
    (e) => e.verificationStatus === 'unverified'
  );
  const disputedExpenses = orderExpenses.filter(
    (e) =>
      e.verificationStatus === 'disputed' ||
      e.verificationStatus === 'duplicate_flagged'
  );

  const revenuePaise = toPaise(order.revenueReceived);
  const verifiedExpensesPaise = verifiedExpenses.reduce(
    (sum, e) => sum + toPaise(e.amount),
    0
  );
  const unverifiedExpensesPaise = unverifiedExpenses.reduce(
    (sum, e) => sum + toPaise(e.amount),
    0
  );
  const disputedExpensesPaise = disputedExpenses.reduce(
    (sum, e) => sum + toPaise(e.amount),
    0
  );
  const deductionsPaise = toPaise(otherApprovedDeductions);

  // Core deterministic formula:
  // Distributable = Revenue Actually Received - Verified Expenses - Other Approved Deductions
  const distributablePaise =
    revenuePaise - verifiedExpensesPaise - deductionsPaise;
  const isNegativeNet = distributablePaise < 0;

  const participatingMembers = members.filter((m) =>
    order.associatedMemberIds.includes(m.id)
  );
  const targetMembers =
    participatingMembers.length > 0 ? participatingMembers : members.slice(0, 5);

  if (targetMembers.length === 0) {
    throw new Error('Cannot calculate settlement: no participating members on order.');
  }

  const orderContributions = contributions.filter(
    (c) => c.orderId === order.id && c.confirmationStatus !== 'disputed'
  );

  // Compute weights per member based on approved/simulated allocation method
  const memberStats = targetMembers.map((member) => {
    const mContribs = orderContributions.filter((c) => c.memberId === member.id);
    const confirmedQuantity = mContribs.reduce((sum, c) => sum + c.quantity, 0);
    const directContributionValue = mContribs.reduce(
      (sum, c) => sum + c.financialValue,
      0
    );
    return {
      member,
      confirmedQuantity,
      directContributionValue,
    };
  });

  const totalQty = memberStats.reduce((s, m) => s + m.confirmedQuantity, 0);
  const totalContribVal = memberStats.reduce(
    (s, m) => s + m.directContributionValue,
    0
  );

  const weights = memberStats.map((stat) => {
    switch (allocationMethod) {
      case 'equal':
        return 1 / memberStats.length;
      case 'quantity_based':
        return totalQty > 0
          ? stat.confirmedQuantity / totalQty
          : 1 / memberStats.length;
      case 'contribution_based':
        return totalContribVal > 0
          ? stat.directContributionValue / totalContribVal
          : 1 / memberStats.length;
      case 'custom_weighted': {
        // 60% quantity share + 40% equal participation share
        const qtyShare =
          totalQty > 0
            ? stat.confirmedQuantity / totalQty
            : 1 / memberStats.length;
        const eqShare = 1 / memberStats.length;
        return 0.6 * qtyShare + 0.4 * eqShare;
      }
      default:
        return 1 / memberStats.length;
    }
  });

  // Allocate exact paise with transparent rounding adjustment on the last member
  let allocatedSoFar = 0;
  const rawPaiseShares = weights.map((w) => Math.floor(distributablePaise * w));
  for (let i = 0; i < rawPaiseShares.length - 1; i++) {
    allocatedSoFar += rawPaiseShares[i];
  }
  const lastIdx = rawPaiseShares.length - 1;
  const exactRemainder = distributablePaise - allocatedSoFar;
  const idealLast = Math.floor(distributablePaise * weights[lastIdx]);
  const roundingPaiseOnLast = exactRemainder - idealLast;
  rawPaiseShares[lastIdx] = exactRemainder;

  const orderPayments = payments.filter((p) => p.orderId === order.id);

  const memberLines: MemberSettlementLine[] = memberStats.map((stat, idx) => {
    const grossSharePaise = rawPaiseShares[idx];
    const roundingPaise = idx === lastIdx ? roundingPaiseOnLast : 0;
    const paidPaise = orderPayments
      .filter((p) => p.memberId === stat.member.id)
      .reduce((s, p) => s + toPaise(p.amount), 0);

    const netPayablePaise = grossSharePaise;
    const outstandingPaise = netPayablePaise - paidPaise;

    let lineStatus: MemberSettlementLine['status'] = existingStatus;
    if (existingStatus === 'approved' || existingStatus === 'partially_paid' || existingStatus === 'paid') {
      if (outstandingPaise <= 0 && netPayablePaise >= 0 && paidPaise > 0) {
        lineStatus = 'paid';
      } else if (paidPaise > 0) {
        lineStatus = 'partially_paid';
      } else {
        lineStatus = 'approved';
      }
    }

    return {
      id: `stl_${order.id}_${stat.member.id}`,
      orderId: order.id,
      memberId: stat.member.id,
      memberName: stat.member.name,
      allocationMethod,
      confirmedQuantity: Number(stat.confirmedQuantity.toFixed(2)),
      directContributionValue: Number(stat.directContributionValue.toFixed(2)),
      grossShare: fromPaise(grossSharePaise),
      expenseReimbursement: 0,
      netPayable: fromPaise(netPayablePaise),
      alreadyPaid: fromPaise(paidPaise),
      outstanding: fromPaise(outstandingPaise),
      roundingAdjustment: fromPaise(roundingPaise),
      status: lineStatus,
    };
  });

  const totalAllocatedPaise = memberLines.reduce(
    (s, l) => s + toPaise(l.netPayable),
    0
  );

  const unresolvedDiscrepancyCount = discrepancies.filter(
    (d) => d.orderId === order.id && (d.status === 'open' || d.status === 'clarification_submitted')
  ).length;

  return {
    orderId: order.id,
    orderCode: order.orderCode,
    allocationMethod,
    revenueReceived: fromPaise(revenuePaise),
    verifiedExpensesTotal: fromPaise(verifiedExpensesPaise),
    unverifiedExpensesTotal: fromPaise(unverifiedExpensesPaise),
    disputedExpensesTotal: fromPaise(disputedExpensesPaise),
    otherApprovedDeductions: fromPaise(deductionsPaise),
    distributableAmount: fromPaise(distributablePaise),
    isNegativeNet,
    totalAllocated: fromPaise(totalAllocatedPaise),
    roundingAdjustmentTotal: fromPaise(roundingPaiseOnLast),
    unresolvedDiscrepancyCount,
    memberLines,
  };
}

export function simulateAllAllocationMethods(
  input: Omit<CalculateSettlementInput, 'allocationMethod'>
): Record<AllocationMethod, SettlementCalculationResult> {
  const methods: AllocationMethod[] = [
    'equal',
    'quantity_based',
    'contribution_based',
    'custom_weighted',
  ];
  return methods.reduce((acc, method) => {
    acc[method] = calculateDeterministicSettlement({
      ...input,
      allocationMethod: method,
      existingStatus: 'simulated',
    });
    return acc;
  }, {} as Record<AllocationMethod, SettlementCalculationResult>);
}
