import { jsPDF } from 'jspdf';
import {
  CollectiveOrder,
  HisaabWorkspaceState,
  SettlementCalculationResult,
} from '../types/hisaab.ts';

export function generateOrderClosurePassportPdf(
  order: CollectiveOrder,
  workspace: HisaabWorkspaceState,
  settlementSummary: SettlementCalculationResult
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const maxW = pageWidth - margin * 2;
  let y = 48;

  const uniqueRef = `HSP-${order.orderCode}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const group =
    workspace.groups.find((g) => g.id === order.groupId) || workspace.groups[0];

  const ensureSpace = (needed = 40) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  const sectionHeader = (title: string) => {
    ensureSpace(34);
    y += 10;
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, maxW, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(title, margin + 10, y + 15);
    doc.setTextColor(15, 23, 42);
    y += 34;
  };

  const writeLine = (text: string, step = 15) => {
    ensureSpace(step + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(text, margin, y, { maxWidth: maxW });
    y += step;
  };

  const finalClosureStatus =
    settlementSummary.unresolvedDiscrepancyCount > 0
      ? `OPEN EXCEPTIONS (${settlementSummary.unresolvedDiscrepancyCount} unresolved discrepancies)`
      : order.reconciliationStatus.toUpperCase();

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 94, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 90, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('HISAABSAATHI · DIGITAL ORDER CLOSURE PASSPORT', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Passport Ref: ${uniqueRef}  |  Group: ${group?.name || 'Sakhi Udyog Producer Group'}`,
    margin,
    56
  );
  doc.text(
    `17. Final Closure Status: ${finalClosureStatus}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    margin,
    74
  );

  y = 114;
  doc.setTextColor(15, 23, 42);

  // Sections 1 to 8: Group, Order, Agreed Value, Revenue Received, Expense Buckets & Surplus
  sectionHeader('1–8. GROUP, ORDER & RECONCILED FINANCIAL SUMMARY');
  writeLine(
    `1. Group Information: ${group?.name || 'N/A'} · ${group?.location || 'N/A'} · Reg: ${group?.registrationCode || 'N/A'}`
  );
  writeLine(
    `2. Order Information: ${order.orderCode} | ${order.productName} | Buyer: ${order.customerRef} | Dates: ${order.orderDate} to ${order.deliveryDate}`
  );
  writeLine(
    `3. Agreed Order Value: INR ${order.agreedOrderValue.toLocaleString('en-IN')}   |   4. Revenue Actually Received: INR ${settlementSummary.revenueReceived.toLocaleString('en-IN')}`
  );
  writeLine(
    `5. Verified Expenses (Deducted): INR ${settlementSummary.verifiedExpensesTotal.toLocaleString('en-IN')}`
  );
  writeLine(
    `6. Unverified Expenses (Excluded): INR ${settlementSummary.unverifiedExpensesTotal.toLocaleString('en-IN')}   |   7. Disputed Expenses (Excluded): INR ${settlementSummary.disputedExpensesTotal.toLocaleString('en-IN')}`
  );
  writeLine(
    `8. Distributable Surplus: INR ${settlementSummary.distributableAmount.toLocaleString('en-IN')}   |   13. Allocation Rule: ${settlementSummary.allocationMethod}`
  );

  const expenses = workspace.expenses.filter((e) => e.orderId === order.id);
  expenses.forEach((e) => {
    const ev = workspace.evidence.find((v) => v.expenseId === e.id);
    writeLine(
      `   • [${e.verificationStatus.toUpperCase()}] ${e.category} · INR ${e.amount.toLocaleString('en-IN')} by ${e.memberName} (${e.paymentMethod.toUpperCase()}) · Receipt: ${ev ? `${ev.fileName} (OCR INR ${ev.ocrExtractedAmount ?? 'N/A'})` : 'MISSING'}`,
      16
    );
  });

  // Section 9: Member Contributions
  const contribs = workspace.contributions.filter((c) => c.orderId === order.id);
  sectionHeader('9. MEMBER CONTRIBUTIONS & CONFIRMATIONS');
  if (contribs.length === 0) {
    writeLine('No member contributions recorded for this order.');
  } else {
    contribs.forEach((c) => {
      writeLine(
        `• ${c.memberName}: ${c.quantity} ${c.unit} (${c.contributionType}) · Value INR ${c.financialValue.toLocaleString('en-IN')} · Status: ${c.confirmationStatus.toUpperCase()}`
      );
    });
  }

  // Section 10: Production & Delivery Summary
  const items = workspace.orderItems.filter((i) => i.orderId === order.id);
  sectionHeader('10. PRODUCTION & DELIVERY TRACEABILITY SUMMARY');
  items.forEach((item) => {
    writeLine(
      `${item.itemName}: Required ${item.requiredQty} ${item.unit} | Produced ${item.producedQty} | Accepted ${item.acceptedQty} | Rejected ${item.rejectedQty} | Delivered ${item.deliveredQty}${item.notes ? ` · Note: ${item.notes}` : ''}`,
      18
    );
  });

  // Sections 11 & 12: Discrepancies & Corrections
  const discs = workspace.discrepancies.filter((d) => d.orderId === order.id);
  const corrs = workspace.corrections.filter((c) => c.orderId === order.id);
  sectionHeader('11 & 12. DISCREPANCIES & IMMUTABLE CORRECTIONS');
  if (discs.length === 0) {
    writeLine('11. Discrepancies: None recorded.');
  } else {
    discs.forEach((d) => {
      writeLine(
        `• Discrepancy [${d.status.toUpperCase()} / ${d.severity.toUpperCase()}]: ${d.description}`,
        20
      );
    });
  }
  if (corrs.length === 0) {
    writeLine('12. Corrections: None recorded.');
  } else {
    corrs.forEach((c) => {
      writeLine(
        `• Correction: ${c.oldValue} -> ${c.newValue} | Reason: ${c.reason} | Approved by: ${c.approvedBy}`,
        20
      );
    });
  }

  // Sections 13, 14, 15, 16, 17: Allocation, Member Settlement, Approvals, Payments & Closure
  const apps = workspace.approvals.filter((a) => a.orderId === order.id);
  const payments = workspace.payments.filter((p) => p.orderId === order.id);
  sectionHeader('13–17. ALLOCATION, MEMBER SETTLEMENTS, APPROVALS & PAYMENTS');
  writeLine(
    `13. Allocation Rule: ${settlementSummary.allocationMethod} (Rounding reconciled: INR ${settlementSummary.roundingAdjustmentTotal})`
  );
  writeLine('14. Member-Wise Settlement:');
  settlementSummary.memberLines.forEach((line) => {
    writeLine(
      `   • ${line.memberName}: Confirmed Qty ${line.confirmedQuantity} | Net Payable INR ${line.netPayable.toLocaleString('en-IN')} | Paid INR ${line.alreadyPaid.toLocaleString('en-IN')} | Outstanding INR ${line.outstanding.toLocaleString('en-IN')} [${line.status.toUpperCase()}]`
    );
  });

  writeLine('15. Approval History:');
  if (apps.length === 0) {
    writeLine('   • Pending final settlement approval.');
  } else {
    apps.forEach((a) => {
      writeLine(
        `   • [${a.approvalType}] ${a.approvedByName} (${a.approvedByRole}) on ${a.createdAt.slice(0, 10)} — ${a.notes}`,
        18
      );
    });
  }

  writeLine(
    `16. Payment Status: ${payments.length} disbursement(s) recorded totalling INR ${payments.reduce((s, p) => s + p.amount, 0).toLocaleString('en-IN')}`
  );
  payments.forEach((p) => {
    writeLine(
      `   • ${p.memberName}: INR ${p.amount.toLocaleString('en-IN')} via ${p.method.toUpperCase()} (${p.reference}) on ${p.paidAt.slice(0, 10)}`
    );
  });

  writeLine(`17. Final Closure Status: ${finalClosureStatus}`);

  ensureSpace(36);
  y += 12;
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Note: Sample/demonstration records are explicitly labelled. Unresolved discrepancies are disclosed honestly until verified.',
    margin,
    y
  );

  doc.save(`HisaabSaathi_Passport_${order.orderCode}.pdf`);
  return uniqueRef;
}
