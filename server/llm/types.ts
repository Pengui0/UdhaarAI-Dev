export type LlmProviderName = 'bedrock' | 'gemini' | 'deterministic';

export type TransactionCategory =
  | 'CUSTOMER_QR_INFLOW'
  | 'SUPPLIER_OUTFLOW'
  | 'UTILITY_EXPENSE'
  | 'RENT'
  | 'PERSONAL_TRANSFER';

export interface MemoInput {
  index: number;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  memo: string;
}

export interface ParseContext {
  merchantName?: string;
  businessType?: string;
}

export interface ParsedMemoClassification {
  index: number;
  counterparty: string;
  category: TransactionCategory;
}

export interface ParseTransactionsResult {
  items: ParsedMemoClassification[];
  providerUsed: LlmProviderName;
  fallbackReason?: string;
}

export interface StatementImageTransaction {
  date: string;
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  memo: string;
}

export interface UnderwritingMetricsInput {
  avgMonthlyIncome: number;
  avgMonthlyExpenses: number;
  volatilityScore: number | string;
  volatilityLabel?: string;
  lowBalanceDays?: number;
  topCustomerConcentration: number | string;
}

export interface UnderwritingOfferInput {
  eligibleAmount: number;
  interestRate: number | string;
  skimRate: number | string;
  tenureMonths?: number;
  merchantName?: string;
  businessType?: string;
}

export interface ExplanationOutput {
  summary: string;
  keyHighlights: string[];
  audioTranscript: string;
}

export interface ExplainUnderwritingResult {
  data: ExplanationOutput;
  engine: string;
  providerUsed: LlmProviderName;
  fallbackReason?: string;
}

export interface LlmProvider {
  readonly name: LlmProviderName;
  parseTransactions(
    rawMemos: MemoInput[],
    context?: ParseContext
  ): Promise<ParseTransactionsResult>;
  explainUnderwriting(
    metrics: UnderwritingMetricsInput,
    offer: UnderwritingOfferInput,
    language: string
  ): Promise<ExplainUnderwritingResult>;
  extractStatementImage?(imageBase64: string, mimeType: string): Promise<StatementImageTransaction[]>;
}
