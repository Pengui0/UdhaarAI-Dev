import assert from 'node:assert/strict';
import test from 'node:test';
import { repaymentSkimBodySchema } from './schemas';

test('repayment schema accepts null, missing, and valid database loan IDs', () => {
  const withNull = repaymentSkimBodySchema.parse({
    loanId: 'LN-1',
    dbLoanId: null,
  });
  assert.equal(withNull.dbLoanId, null);

  const withoutDbLoanId = repaymentSkimBodySchema.parse({ loanId: 'LN-1' });
  assert.equal(withoutDbLoanId.dbLoanId, undefined);

  const withDbLoanId = repaymentSkimBodySchema.parse({
    loanId: 'LN-1',
    dbLoanId: ' DB-LN-1 ',
  });
  assert.equal(withDbLoanId.dbLoanId, 'DB-LN-1');
});
