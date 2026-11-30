import { z } from 'zod';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export const consentMetadataSchema = z.object({
  version: z.string().trim().min(1).max(40),
  timestamp: z.string().trim().min(1).max(64),
});

export const parseStatementBodySchema = z.object({
  rawText: z.string().trim().min(1, 'rawText is required (CSV or TXT statement).'),
  fileName: z.string().trim().max(255).optional(),
  mimeType: z.string().trim().max(120).optional(),
  consent: consentMetadataSchema.optional(),
});

export const parsePdfStatementBodySchema = z.object({
  fileBase64: z.string().trim().min(1, 'A PDF file is required.'),
  fileName: z.string().trim().max(255).optional(),
  mimeType: z.string().trim().max(120).optional(),
  consent: consentMetadataSchema.optional(),
});

export const parseStatementImageBodySchema = z.object({
  imageBase64: z.string().min(1).max(12_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  fileName: z.string().trim().max(255).optional(),
  consent: consentMetadataSchema.optional(),
});

const nonNegativeFinite = (max: number) =>
  z.coerce.number().finite().min(0).max(max);

export const underwriteBodySchema = z.object({
  monthlyInflow: nonNegativeFinite(1_000_000_000).default(85000),
  monthlyOutflow: nonNegativeFinite(1_000_000_000).default(51000),
  dailyTxnCount: nonNegativeFinite(100_000).default(48),
  volatilityScore: nonNegativeFinite(1000).default(14.2),
  lowBalanceDays: z.coerce.number().finite().min(0).max(366).default(1),
  topCustomerConcentration: nonNegativeFinite(100).default(8.4),
  monthsCovered: z.coerce.number().finite().min(0).max(120).optional(),
  creditCount: z.coerce.number().finite().min(0).max(1_000_000).optional(),
  requestedAmount: z.coerce.number().finite().positive().max(100_000_000).optional(),
  requestedTenureMonths: z.coerce.number().int().min(1).max(120).optional(),
  category: z.string().trim().max(80).optional(),
  merchantName: z.string().trim().max(80).optional(),
  language: z.string().trim().max(30).optional(),
});

export const explainBodySchema = z.object({
  merchantName: z.string().trim().max(80).optional(),
  businessType: z.string().trim().max(80).optional(),
  language: z.string().trim().min(1).max(30).default('English'),
  analytics: z
    .object({
      avgMonthlyIncome: nonNegativeFinite(1_000_000_000).optional(),
      avgMonthlyExpenses: nonNegativeFinite(1_000_000_000).optional(),
      volatilityScore: z.union([z.string().max(30), nonNegativeFinite(1000)]).optional(),
      volatilityLabel: z.string().trim().max(40).optional(),
      lowBalanceDays: z.coerce.number().finite().min(0).max(366).optional(),
      topCustomerConcentration: z.union([z.string().max(30), nonNegativeFinite(100)]).optional(),
      eligibleAmount: nonNegativeFinite(1_000_000_000).optional(),
      interestRate: z.union([z.string().max(30), nonNegativeFinite(100)]).optional(),
      skimRate: z.union([z.string().max(30), nonNegativeFinite(100)]).optional(),
    })
    .optional(),
});

export const loanDisburseBodySchema = z.object({
  merchantName: z.string().trim().min(1).max(80).default('Merchant'),
  shopName: z.string().trim().min(1).max(120).default('Retail Shop'),
  lenderName: z.string().trim().min(1).max(120).default('Partner lender'),
  disbursedAmount: z.coerce.number().finite().gt(0).max(100_000_000).default(150000),
  tenureMonths: z.coerce.number().int().min(1).max(120).default(9),
  interestRateMonthly: z.coerce.number().finite().min(0).max(25).default(1.15),
  skimPercentage: z.coerce.number().finite().min(0).max(100).default(6.0),
  analytics: z
    .object({
      avgMonthlyIncome: nonNegativeFinite(1_000_000_000).optional(),
      avgMonthlyExpenses: nonNegativeFinite(1_000_000_000).optional(),
      volatilityScore: nonNegativeFinite(1000).optional(),
      lowBalanceDays: z.coerce.number().finite().min(0).max(366).optional(),
      topCustomerConcentration: nonNegativeFinite(100).optional(),
      monthsCovered: z.coerce.number().finite().min(0).max(120).optional(),
      creditCount: z.coerce.number().finite().min(0).max(1_000_000).optional(),
    })
    .optional(),
});

export const repaymentSkimBodySchema = z.object({
  loanId: z.string().trim().min(1).max(64).optional(),
  dbLoanId: z.string().trim().min(1).max(64).nullable().optional(),
  incomingAmount: z.coerce.number().finite().gt(0).max(100_000_000).default(500),
  customerName: z.string().trim().min(1).max(80).default('Customer QR'),
  customerVpa: z.string().trim().min(1).max(120).default('customer@upi'),
  skimRatePercent: z.coerce.number().finite().min(0).max(100).default(6.0),
  repaymentType: z.enum(['AUTO_SKIM', 'DIRECT_REPAYMENT']).default('AUTO_SKIM'),
});

export const repaymentExtraBodySchema = z.object({
  loanId: z.string().trim().min(1).max(64).optional(),
  dbLoanId: z.string().trim().min(1).max(64).nullable().optional(),
  amount: z.coerce.number().finite().gt(0).max(100_000_000),
});

export const repaymentCloseBodySchema = z.object({
  loanId: z.string().trim().min(1).max(64).optional(),
  dbLoanId: z.string().trim().min(1).max(64).nullable().optional(),
});

export const repaymentPreviewBodySchema = z.object({
  loanId: z.string().trim().min(1).max(64).optional(),
  dbLoanId: z.string().trim().min(1).max(64).nullable().optional(),
  totalRepayable: z.coerce.number().finite().gt(0).max(100_000_000).optional(),
  outstandingBalance: z.coerce.number().finite().min(0).max(100_000_000).optional(),
  skimPercentage: z.coerce.number().finite().min(0).max(100).optional(),
  createdAt: z.string().trim().max(64).optional(),
  transactions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(120).optional(),
        date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
        direction: z.enum(['CREDIT', 'DEBIT']),
        amount: z.coerce.number().finite().gt(0).max(1_000_000_000),
        counterparty: z.string().max(120).optional(),
        memo: z.string().max(500).optional(),
      })
    )
    .max(5000)
    .optional(),
});

export const speakBodySchema = z.object({
  text: z.string().trim().min(1, 'text is required.').max(1500, 'text must be at most 1500 characters.'),
  language: z.enum(['en', 'hi', 'ta', 'bn', 'mr']),
});

export const transactionCategorySchema = z.enum([
  'CUSTOMER_QR_INFLOW',
  'SUPPLIER_OUTFLOW',
  'UTILITY_EXPENSE',
  'RENT',
  'PERSONAL_TRANSFER',
]);

export const recalculateStatementBodySchema = z.object({
  transactions: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(120),
        date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
        direction: z.enum(['CREDIT', 'DEBIT']),
        amount: z.coerce.number().finite().gt(0).max(1_000_000_000),
        memo: z.string().max(500).default(''),
        counterparty: z.string().max(120).default(''),
        category: transactionCategorySchema,
      })
    )
    .min(1)
    .max(5000),
  rawStats: z
    .object({
      totalRows: z.coerce.number().int().min(0).max(100_000).default(0),
      duplicatesRemoved: z.coerce.number().int().min(0).max(100_000).default(0),
      rejectedRows: z
        .array(
          z.object({
            line: z.coerce.number().int().min(1),
            reason: z.string().max(300),
            rawLine: z.string().max(500),
          })
        )
        .max(500)
        .default([]),
    })
    .optional(),
});
