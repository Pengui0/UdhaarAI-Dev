export type LanguageCode = 'en' | 'hi' | 'ta' | 'bn' | 'mr';

export interface LanguageInfo {
  code: LanguageCode;
  name: string;
  nativeName: string;
  flag: string;
  greeting: string;
}

export interface UPITransaction {
  id: string;
  timestamp: string;
  counterparty: string;
  counterpartyUPI: string;
  category: 'CUSTOMER_QR_INFLOW' | 'SUPPLIER_OUTFLOW' | 'UTILITY_EXPENSE' | 'RENT' | 'PERSONAL_TRANSFER';
  direction: 'INFLOW' | 'OUTFLOW';
  amount: number;
  mode: 'UPI_QR' | 'UPI_P2P' | 'IMPS' | 'NEFT';
  memo?: string;
  isFlaggedRoundtrip?: boolean;
}

export interface MonthlyCashflow {
  month: string;
  monthLabel: string;
  inflow: number;
  outflow: number;
  netCashflow: number;
  transactionCount: number;
  qrSharePercent: number;
}

export interface AuthMerchant {
  id: string;
  email: string;
  name: string;
  shopName: string;
  category: string;
  city: string;
  state: string;
  vpa: string;
  qrProvider: string;
  establishedYear: number;
  avatar: string;
  accentColor: string;
}

export interface MerchantPersona {
  id: string;
  name: string;
  shopName: string;
  category: string;
  city: string;
  state: string;
  dailyFootfall: number;
  qrProvider: string;
  vpa: string;
  establishedYear: number;
  avatar: string;
  accentColor: string;
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number;
  volatilityLabel: 'Very Low Risk' | 'Low Risk' | 'Moderate Risk' | 'High Risk';
  lowBalanceDays: number;
  topCustomerConcentration: number;
  dailyTxnCount: number;
  cashBufferDays: number;
  eligibleAmount: number;
  interestRatePerMonth: number;
  annualInterestRate: number;
  recommendedTenureMonths: number;
  recommendedSkimRate: number;
  monthlyData: MonthlyCashflow[];
  transactions: UPITransaction[];
  explanation: Record<LanguageCode, {
    summary: string;
    highlights: string[];
    audioTranscript: string;
  }>;
}

export interface StatementParseReport {
  totalRows: number;
  acceptedRows: number;
  rejectedRows: Array<{
    line: number;
    reason: string;
    rawLine: string;
  }>;
  firstDate: string | null;
  lastDate: string | null;
  monthsCovered: number;
  creditCount: number;
  debitCount: number;
  duplicatesRemoved: number;
  selfTransfersExcluded: number;
  categoryCounts: Record<UPITransaction['category'], number>;
}

export interface CashflowReportData {
  reportId: string;
  generatedAt: string;
  persona: MerchantPersona;
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  growthVsLastQuarter: number;
  monthsCovered: number;
  volatilityScore: number;
  volatilityLabel: string;
  lowBalanceDays: number;
  topCustomerConcentration: number;
  dailyTxnCount: number;
  cashBufferDays: number;
  creditCount?: number;
  debitCount?: number;
  parseReport?: StatementParseReport;
  eligibleAmount: number;
  interestRate: number;
  tenureMonths: number;
  skimRatePercent: number;
  decision?: 'ELIGIBLE' | 'NEEDS_MORE_DATA' | 'NOT_YET';
  reasons?: string[];
  checks?: Array<{
    code: string;
    passed: boolean;
    actual: number;
    required: number;
  }>;
  explanationEngine?: 'bedrock' | 'gemini' | 'deterministic';
  explanation: {
    summary: string;
    highlights: string[];
    audioTranscript: string;
  };
}

export interface SkimEvent {
  id: string;
  timestamp: string;
  customerName: string;
  customerVpa: string;
  paymentAmount: number;
  skimAmount: number;
  netSettlement: number;
  skimPercentage: number;
  loanBalanceAfter: number;
  repaymentType?: 'AUTO_SKIM' | 'DIRECT_REPAYMENT';
}

export interface SkimPaymentResult {
  skimEvent: SkimEvent;
  loan: Pick<ActiveLoan, 'amountRepaid' | 'outstandingBalance' | 'status'>;
}

export interface ActiveLoan {
  id: string;
  merchantName?: string;
  shopName?: string;
  /** Primary key of the persisted loan record (when a backend is configured). */
  dbLoanId?: string | null;
  lenderName: string;
  lenderLogo: string;
  disbursedAmount: number;
  totalRepayable: number;
  amountRepaid: number;
  outstandingBalance: number;
  interestRateMonthly: number;
  skimPercentage: number;
  tenureMonths: number;
  disbursedDate: string;
  status: 'ACTIVE' | 'SETTLED' | 'PENDING';
  skimHistory: SkimEvent[];
  creditScore: number;
  creditScoreChange: number;
  nextUnlockAmount: number;
}

export type AppScreen = 'upload' | 'cashflow' | 'loan-offer' | 'repayment';
