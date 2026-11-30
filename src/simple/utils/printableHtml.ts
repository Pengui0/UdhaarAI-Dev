export interface PrintableLoanSummaryInput {
  refNumber: string;
  disbursedDate: string;
  merchantName: string;
  shopName: string;
  lenderName: string;
  disbursedAmount: number;
  tenureMonths: number;
  monthlyCost: number;
  totalRepayable: number;
  skimPercentage: number;
  disclaimer: string;
  labels: {
    title: string;
    refLabel: string;
    dateLabel: string;
    shopLabel: string;
    lenderLabel: string;
    amountLabel: string;
    monthsLabel: string;
    monthlyCostLabel: string;
    totalLabel: string;
    shareLabel: string;
    printBtn: string;
  };
}

export interface PrintableStatementInput {
  refNumber: string;
  disbursedDate: string;
  nextReviewDate: string;
  merchantName: string;
  totalRepayable: number;
  amountRepaid: number;
  outstandingBalance: number;
  skimPercentage: number;
  actions: Array<{
    date: string;
    label: string;
    amount: number;
    applied: number;
    balanceAfter: number;
  }>;
  recentSalesRows: Array<{
    date: string;
    counterparty: string;
    saleAmount: number;
    shareTaken: number;
    balanceAfter: number;
  }>;
  labels: {
    title: string;
    refLabel: string;
    stillToPayLabel: string;
    paidLabel: string;
    totalLabel: string;
    nextReviewLabel: string;
    shareLabel: string;
    recordedTitle: string;
    last30Title: string;
    dateCol: string;
    noteCol: string;
    saleCol: string;
    shareCol: string;
    balanceCol: string;
    printBtn: string;
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtInr(n: number): string {
  return `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
}

const SHARED_PRINT_CSS = `
  body { font-family: system-ui, -apple-system, sans-serif; color: #0B1B3A; margin: 24px; line-height: 1.5; }
  .sheet { max-width: 720px; margin: 0 auto; border: 1px solid #D5DCEB; border-radius: 12px; padding: 24px; background: #fff; }
  h1 { font-size: 22px; margin: 0 0 8px; }
  h2 { font-size: 16px; margin: 20px 0 8px; }
  .meta { color: #3B4A66; font-size: 14px; margin-bottom: 16px; }
  .grid { width: 100%; border-collapse: collapse; margin-top: 8px; }
  .grid th, .grid td { border-bottom: 1px solid #D5DCEB; padding: 8px 10px; text-align: left; font-size: 14px; }
  .grid td.num, .grid th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .print-btn { background: #1D3FBF; color: #fff; border: 0; border-radius: 8px; padding: 10px 16px; font-weight: 700; cursor: pointer; margin-bottom: 16px; }
  @page { margin: 16mm; }
  @media print { .no-print { display: none !important; } body { margin: 0; } .sheet { border: 0; padding: 0; } }
`;

export function buildLoanSummaryHtml(input: PrintableLoanSummaryInput): string {
  const { labels } = input;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(labels.title)} - ${escapeHtml(input.refNumber)}</title>
  <style>${SHARED_PRINT_CSS}</style>
</head>
<body>
  <div class="sheet">
    <button class="no-print print-btn" onclick="window.print()">${escapeHtml(labels.printBtn)}</button>
    <h1>${escapeHtml(labels.title)}</h1>
    <div class="meta">${escapeHtml(labels.refLabel)}: <strong>${escapeHtml(input.refNumber)}</strong> &bull; ${escapeHtml(labels.dateLabel)}: ${escapeHtml(input.disbursedDate)}</div>
    <p class="meta">${escapeHtml(input.disclaimer)}</p>
    <table class="grid">
      <tbody>
        <tr><th>${escapeHtml(labels.shopLabel)}</th><td class="num">${escapeHtml(input.shopName)} (${escapeHtml(input.merchantName)})</td></tr>
        <tr><th>${escapeHtml(labels.lenderLabel)}</th><td class="num">${escapeHtml(input.lenderName)}</td></tr>
        <tr><th>${escapeHtml(labels.amountLabel)}</th><td class="num"><strong>${escapeHtml(fmtInr(input.disbursedAmount))}</strong></td></tr>
        <tr><th>${escapeHtml(labels.monthsLabel)}</th><td class="num">${escapeHtml(input.tenureMonths)}</td></tr>
        <tr><th>${escapeHtml(labels.monthlyCostLabel)}</th><td class="num">${escapeHtml(fmtInr(input.monthlyCost))}</td></tr>
        <tr><th>${escapeHtml(labels.totalLabel)}</th><td class="num"><strong>${escapeHtml(fmtInr(input.totalRepayable))}</strong></td></tr>
        <tr><th>${escapeHtml(labels.shareLabel)}</th><td class="num">${escapeHtml(Math.round(input.skimPercentage * 10) / 10)}%</td></tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

export function buildRepaymentStatementHtml(input: PrintableStatementInput): string {
  const { labels } = input;
  const actionRows = input.actions
    .map(
      (a) =>
        `<tr><td>${escapeHtml(a.date)}</td><td>${escapeHtml(a.label)}</td><td class="num">${escapeHtml(fmtInr(a.amount))}</td><td class="num">${escapeHtml(fmtInr(a.applied))}</td><td class="num">${escapeHtml(fmtInr(a.balanceAfter))}</td></tr>`
    )
    .join('');

  const salesRows = input.recentSalesRows
    .map(
      (r) =>
        `<tr><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.counterparty)}</td><td class="num">${escapeHtml(fmtInr(r.saleAmount))}</td><td class="num">${escapeHtml(fmtInr(r.shareTaken))}</td><td class="num">${escapeHtml(fmtInr(r.balanceAfter))}</td></tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(labels.title)} - ${escapeHtml(input.refNumber)}</title>
  <style>${SHARED_PRINT_CSS}</style>
</head>
<body>
  <div class="sheet">
    <button class="no-print print-btn" onclick="window.print()">${escapeHtml(labels.printBtn)}</button>
    <h1>${escapeHtml(labels.title)}</h1>
    <div class="meta">${escapeHtml(labels.refLabel)}: <strong>${escapeHtml(input.refNumber)}</strong> &bull; ${escapeHtml(input.disbursedDate)} &bull; ${escapeHtml(labels.nextReviewLabel)}: ${escapeHtml(input.nextReviewDate)}</div>
    <table class="grid">
      <tbody>
        <tr><th>${escapeHtml(labels.stillToPayLabel)}</th><td class="num"><strong>${escapeHtml(fmtInr(input.outstandingBalance))}</strong></td></tr>
        <tr><th>${escapeHtml(labels.paidLabel)}</th><td class="num">${escapeHtml(fmtInr(input.amountRepaid))}</td></tr>
        <tr><th>${escapeHtml(labels.totalLabel)}</th><td class="num">${escapeHtml(fmtInr(input.totalRepayable))}</td></tr>
        <tr><th>${escapeHtml(labels.shareLabel)}</th><td class="num">${escapeHtml(Math.round(input.skimPercentage * 10) / 10)}%</td></tr>
      </tbody>
    </table>
    ${
      actionRows
        ? `<h2>${escapeHtml(labels.recordedTitle)}</h2>
    <table class="grid">
      <thead><tr><th>${escapeHtml(labels.dateCol)}</th><th>${escapeHtml(labels.noteCol)}</th><th class="num">${escapeHtml(labels.saleCol)}</th><th class="num">${escapeHtml(labels.shareCol)}</th><th class="num">${escapeHtml(labels.balanceCol)}</th></tr></thead>
      <tbody>${actionRows}</tbody>
    </table>`
        : ''
    }
    ${
      salesRows
        ? `<h2>${escapeHtml(labels.last30Title)}</h2>
    <table class="grid">
      <thead><tr><th>${escapeHtml(labels.dateCol)}</th><th>${escapeHtml(labels.noteCol)}</th><th class="num">${escapeHtml(labels.saleCol)}</th><th class="num">${escapeHtml(labels.shareCol)}</th><th class="num">${escapeHtml(labels.balanceCol)}</th></tr></thead>
      <tbody>${salesRows}</tbody>
    </table>`
        : ''
    }
  </div>
</body>
</html>`;
}

export function downloadPrintableHtml(filename: string, html: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    return;
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
