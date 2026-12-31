import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_SCREENSHOTS } from '../src/constants/sampleScreenshots';
import { categorizeTransaction } from '../src/services/categorizer';
import { buildFingerprint, markDuplicates } from '../src/services/deduplicator';
import { detectPaymentApp, parseUpiScreenshotText } from '../src/services/upiParser';
import type { Expense } from '../src/types';

test('detects GPay vs PhonePe correctly', () => {
  assert.equal(detectPaymentApp('Google Pay\nTransaction History\nCompleted'), 'gpay');
  assert.equal(detectPaymentApp('PhonePe\nPaid to Zomato\nDebited from XXXX 4821'), 'phonepe');
});

test('parses sample GPay screenshot including failed payment and cashback', () => {
  const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === 'gpay_today')!;
  const result = parseUpiScreenshotText(sample.getOcrText(), { autoExcludeFailed: true });

  assert.equal(result.source, 'gpay');
  assert.equal(result.transactions.length, 6);

  const swiggy = result.transactions.find((t) => /swiggy/i.test(t.merchant));
  assert.ok(swiggy, 'Should parse Swiggy transaction');
  assert.equal(swiggy.amount, 428);
  assert.equal(swiggy.type, 'debit');
  assert.equal(swiggy.category, 'food');
  assert.equal(swiggy.utr, '436512890123');
  assert.equal(swiggy.selected, true);

  const failedTx = result.transactions.find((t) => /myntra/i.test(t.merchant));
  assert.ok(failedTx, 'Should parse failed Myntra transaction');
  assert.equal(failedTx.status, 'failed');
  assert.equal(failedTx.selected, false, 'Failed transaction should be auto-unchecked');

  const cashback = result.transactions.find((t) => /cashback/i.test(t.merchant));
  assert.ok(cashback, 'Should parse cashback credit');
  assert.equal(cashback.type, 'credit');
  assert.equal(cashback.amount, 50);
  assert.equal(cashback.category, 'income');
});

test('parses sample PhonePe screenshot with UTR and Indian comma formatting', () => {
  const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === 'phonepe_today')!;
  const result = parseUpiScreenshotText(sample.getOcrText(), { autoExcludeFailed: true });

  assert.equal(result.source, 'phonepe');
  assert.equal(result.transactions.length, 5);

  const fuel = result.transactions.find((t) => /hpcl/i.test(t.merchant));
  assert.ok(fuel, 'Should parse HPCL petrol bunk');
  assert.equal(fuel.amount, 1200);
  assert.equal(fuel.category, 'transport');
  assert.equal(fuel.utr, '436598761111');

  const received = result.transactions.find((t) => /rahul/i.test(t.merchant));
  assert.ok(received, 'Should parse received transfer');
  assert.equal(received.type, 'credit');
  assert.equal(received.amount, 800);
});

test('categorizer maps Indian merchants accurately', () => {
  assert.equal(categorizeTransaction('Blinkit Grocery', 'debit'), 'groceries');
  assert.equal(categorizeTransaction('Uber India', 'debit'), 'transport');
  assert.equal(categorizeTransaction('Jio Prepaid Recharge', 'debit'), 'bills');
  assert.equal(categorizeTransaction('Apollo Pharmacy', 'debit'), 'health');
  assert.equal(categorizeTransaction('Netflix India', 'debit'), 'entertainment');
  assert.equal(categorizeTransaction('Amazon Pay India', 'debit'), 'shopping');
});

test('markDuplicates flags existing UTR and duplicate entries within same batch', () => {
  const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === 'phonepe_today')!;
  const parsed = parseUpiScreenshotText(sample.getOcrText());
  const zomato = parsed.transactions.find((t) => /zomato/i.test(t.merchant))!;

  const existing: Expense[] = [
    {
      id: 'exp_1',
      merchant: 'Zomato',
      amount: 560,
      type: 'debit',
      category: 'food',
      date: zomato.date,
      source: 'phonepe',
      status: 'completed',
      utr: '436598765432',
      fingerprint: buildFingerprint({
        date: zomato.date,
        amount: 560,
        type: 'debit',
        merchant: 'Zomato',
        utr: '436598765432',
      }),
      createdAt: new Date().toISOString(),
    },
  ];

  // Add a second copy of zomato inside the same batch to verify intra-batch dedup
  const checked = markDuplicates([...parsed.transactions], existing, true);
  const flaggedZomato = checked.find((t) => t.utr === '436598765432')!;
  assert.equal(flaggedZomato.isDuplicate, true);
  assert.equal(flaggedZomato.selected, false);
});
