import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BatchWriteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  createDataStoreRepository,
  DynamoRepository,
  InMemoryRepository,
  resolveDataStoreMode,
  type DynamoDocClientLike,
} from './index';

function createMockDynamoClient() {
  const table = new Map<string, Record<string, any>>();
  const keyOf = (pk: string, sk: string) => `${pk}||${sk}`;

  const docClient: DynamoDocClientLike = {
    async send(command: unknown) {
      if (command instanceof PutCommand) {
        const item = command.input.Item!;
        table.set(keyOf(item.PK, item.SK), { ...item });
        return {};
      }
      if (command instanceof GetCommand) {
        const key = command.input.Key!;
        const item = table.get(keyOf(key.PK, key.SK));
        return { Item: item ? { ...item } : undefined };
      }
      if (command instanceof BatchWriteCommand) {
        const reqs = Object.values(command.input.RequestItems || {}).flat();
        for (const r of reqs) {
          if (r.PutRequest?.Item) {
            const item = r.PutRequest.Item;
            table.set(keyOf(item.PK, item.SK), { ...item });
          }
        }
        return {};
      }
      if (command instanceof QueryCommand) {
        const values = command.input.ExpressionAttributeValues || {};
        const pk = values[':pk'] as string;
        const skPrefix = (values[':skPrefix'] as string) || '';
        const filterExpr = command.input.FilterExpression || '';
        let items = Array.from(table.values()).filter(
          (item) => item.PK === pk && String(item.SK).startsWith(skPrefix)
        );
        if (filterExpr.includes('id = :id')) {
          items = items.filter((item) => item.id === values[':id']);
        }
        if (filterExpr.includes('id = :loanId')) {
          items = items.filter((item) => item.id === values[':loanId']);
        }
        if (filterExpr.includes('#status = :active')) {
          items = items.filter((item) => item.status === values[':active']);
        }
        items.sort((a, b) => String(a.SK).localeCompare(String(b.SK)));
        if (command.input.ScanIndexForward === false) {
          items.reverse();
        }
        if (command.input.Limit) {
          items = items.slice(0, command.input.Limit);
        }
        return { Items: items.map((i) => ({ ...i })) };
      }
      if (command instanceof UpdateCommand) {
        const key = command.input.Key!;
        const existing = table.get(keyOf(key.PK, key.SK));
        if (!existing) return {};
        const v = command.input.ExpressionAttributeValues || {};
        if (':ar' in v) existing.amount_repaid = v[':ar'];
        if (':ob' in v) existing.outstanding_balance = v[':ob'];
        if (':st' in v) existing.status = v[':st'];
        if (':ea' in v) existing.eligible_amount = v[':ea'];
        if (':ir' in v) existing.interest_rate = v[':ir'];
        if (':tm' in v) existing.tenure_months = v[':tm'];
        if (':sr' in v) existing.skim_rate_percent = v[':sr'];
        return {};
      }
      throw new Error('Unsupported mock DynamoDB command');
    },
  };

  return { docClient, table };
}

test('factory defaults DATA_STORE to memory and falls back cleanly when supabase is unconfigured', () => {
  assert.equal(resolveDataStoreMode(undefined), 'memory');
  assert.equal(resolveDataStoreMode(''), 'memory');
  assert.equal(resolveDataStoreMode('unknown'), 'memory');
  assert.equal(resolveDataStoreMode('dynamodb'), 'dynamodb');
  assert.equal(resolveDataStoreMode('supabase'), 'supabase');

  assert.equal(createDataStoreRepository({ rawMode: undefined }).mode, 'memory');
  assert.equal(createDataStoreRepository({ rawMode: 'supabase', supabaseAdmin: null }).mode, 'memory');
  assert.equal(createDataStoreRepository({ rawMode: 'dynamodb' }).mode, 'dynamodb');
});

test('DynamoRepository stores single-table PK/SK items, batches transactions, and keeps skim_events separate', async () => {
  const { docClient, table } = createMockDynamoClient();
  const repo = new DynamoRepository({ docClient, tableName: 'udhaarai-test' });
  const merchantId = 'anon_session-123';
  const ttlEpoch = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;

  await repo.upsertMerchant(
    {
      id: merchantId,
      name: 'Ramesh',
      shop_name: 'Chai Tapri',
      category: 'F&B',
    },
    ttlEpoch
  );
  const merchant = await repo.getMerchant(merchantId);
  assert.equal(merchant?.shop_name, 'Chai Tapri');

  const report = await repo.saveCashflowReport(
    merchantId,
    {
      avgMonthlyIncome: 85000,
      avgMonthlyExpenses: 50000,
      volatilityScore: 12,
      volatilityLabel: 'Low Risk',
      lowBalanceDays: 1,
      topCustomerConcentration: 8,
      topCustomerName: 'Rahul',
      dailyTxnCount: 40,
      monthsCovered: 3,
      totalTransactions: 30,
      monthlyData: [],
      excludedSelfTransfers: 0,
    },
    790,
    {
      eligibleAmount: 130000,
      interestRateMonthly: 1.15,
      recommendedTenureMonths: 9,
      recommendedSkimRate: 6,
    },
    ttlEpoch
  );
  assert.ok(report);

  await repo.saveTransactions(
    merchantId,
    report.id,
    Array.from({ length: 30 }, (_, idx) => ({
      id: `T-${idx}`,
      date: '2026-01-10',
      direction: 'CREDIT',
      amount: 200,
      memo: 'UPI/CR/Test',
      counterparty: 'Test',
      category: 'CUSTOMER_QR_INFLOW',
    })),
    ttlEpoch
  );

  const latestReport = await repo.getLatestCashflowReport(merchantId);
  assert.equal(latestReport?.id, report.id);
  assert.equal((latestReport as any).ttl, ttlEpoch);

  const loan = await repo.createLoan(
    merchantId,
    {
      lender_name: 'Northern Arc Capital',
      disbursed_amount: 130000,
      total_repayable: 143455,
      amount_repaid: 0,
      outstanding_balance: 143455,
      interest_rate_monthly: 1.15,
      skim_percentage: 6,
      tenure_months: 9,
      credit_score: 790,
      status: 'ACTIVE',
    },
    ttlEpoch
  );

  const activeLoan = await repo.getActiveLoan(merchantId);
  assert.equal(activeLoan?.id, loan.id);

  await repo.addSkimEvent(
    merchantId,
    loan.id,
    {
      customer_name: 'Rahul',
      customer_vpa: 'rahul@okaxis',
      payment_amount: 500,
      skim_amount: 30,
      net_settlement: 470,
      skim_percentage: 6,
      loan_balance_after: 143425,
    },
    ttlEpoch
  );
  await repo.updateLoanBalance(merchantId, loan.id, {
    amount_repaid: 30,
    outstanding_balance: 143425,
    status: 'ACTIVE',
  });

  const updatedLoan = await repo.getLoanById(merchantId, loan.id);
  assert.equal(updatedLoan?.amount_repaid, 30);
  assert.equal(updatedLoan?.outstanding_balance, 143425);
  assert.equal((updatedLoan as any).skimHistory, undefined); // never embedded unboundedly in loan item

  const skims = await repo.listSkimEvents(merchantId, loan.id);
  assert.equal(skims.length, 1);
  assert.equal(skims[0].skim_amount, 30);

  // Verify every anonymous item has 7-day TTL set
  for (const item of table.values()) {
    assert.equal(item.PK, `MERCHANT#${merchantId}`);
    assert.equal(item.ttl, ttlEpoch);
  }
});

test('InMemoryRepository supports the same loan and skim lifecycle', async () => {
  const repo = new InMemoryRepository();
  const loan = await repo.createLoan('demo', {
    lender_name: 'Northern Arc Capital',
    disbursed_amount: 50000,
    total_repayable: 55175,
    amount_repaid: 0,
    outstanding_balance: 55175,
    interest_rate_monthly: 1.15,
    skim_percentage: 7,
    tenure_months: 9,
    credit_score: 720,
    status: 'ACTIVE',
  });
  assert.equal(repo.getActiveLoansCount(), 1);

  await repo.addSkimEvent('demo', loan.id, {
    customer_name: 'Customer',
    customer_vpa: 'c@upi',
    payment_amount: 1000,
    skim_amount: 70,
    net_settlement: 930,
    skim_percentage: 7,
    loan_balance_after: 55105,
  });
  await repo.updateLoanBalance('demo', loan.id, {
    amount_repaid: 70,
    outstanding_balance: 55105,
    status: 'ACTIVE',
  });

  const events = await repo.listSkimEvents('demo', loan.id);
  assert.equal(events.length, 1);
  assert.equal((await repo.getActiveLoan('demo'))?.outstanding_balance, 55105);
});
