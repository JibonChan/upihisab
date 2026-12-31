import assert from 'node:assert/strict';
import test from 'node:test';
import { SAMPLE_SCREENSHOTS } from '../src/constants/sampleScreenshots';
import { categorizeTransaction } from '../src/services/categorizer';
import { buildFingerprint, markDuplicates } from '../src/services/deduplicator';
import { reconstructOcrRows } from '../src/services/ocrLayout';
import { detectPaymentApp, parseUpiScreenshotText } from '../src/services/upiParser';
import type { Expense } from '../src/types';

test('detects GPay vs PhonePe correctly (including headerless GPay list)', () => {
  assert.equal(detectPaymentApp('Google Pay\nTransaction History\nCompleted'), 'gpay');
  assert.equal(detectPaymentApp('Search transactions\nStatus\nPayment method\nDate'), 'gpay');
  assert.equal(detectPaymentApp('PhonePe\nPaid to Zomato\nDebited from XXXX 4821'), 'phonepe');
});

test('parses real GPay scrolling screenshot without counting monthly total as an expense', () => {
  const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === 'gpay_scroll_real')!;
  const result = parseUpiScreenshotText(sample.getOcrText(), { autoExcludeFailed: true });

  assert.equal(result.source, 'gpay');
  assert.equal(result.summaryTotal, 65748.51, 'Should capture December summary total');
  assert.equal(result.transactions.length, 16, 'Should parse 16 real transactions and skip monthly total');

  const bijoy = result.transactions[0];
  assert.equal(bijoy.merchant, 'BIJOY DAS');
  assert.equal(bijoy.amount, 30);
  assert.equal(bijoy.date, '2026-12-31');
  assert.equal(bijoy.category, 'transfer');

  const partha = result.transactions[1];
  assert.equal(partha.merchant, 'Partha pratim kalita');
  assert.equal(partha.amount, 5000);
  assert.equal(partha.date, '2026-12-31');

  const blinkit = result.transactions.find((t) => /blinkit/i.test(t.merchant));
  assert.ok(blinkit);
  assert.equal(blinkit.date, '2026-12-30');
  assert.equal(blinkit.category, 'groceries');

  const autope = result.transactions.find((t) => /autope/i.test(t.merchant));
  assert.ok(autope);
  assert.equal(autope.merchant, 'autope payment solutions private lim...');
  assert.equal(autope.amount, 1068.6);
  assert.equal(autope.category, 'bills');

  const zudio = result.transactions.find((t) => /zudio/i.test(t.merchant));
  assert.ok(zudio);
  assert.equal(zudio.merchant, 'Zudio Guwahati W046 Conversion Z654');
  assert.equal(zudio.amount, 597);
  assert.equal(zudio.category, 'shopping');

  const plate = result.transactions.find((t) => t.merchant === 'AS01UC0620');
  assert.ok(plate);
  assert.equal(plate.category, 'transport');

  const panShops = result.transactions.filter((t) => /master pan shop/i.test(t.merchant));
  assert.equal(panShops.length, 3, 'Should keep all 3 repeated MASTER PAN SHOP rows');

  const paratha = result.transactions.find((t) => /paratha/i.test(t.merchant));
  assert.ok(paratha);
  assert.equal(paratha.category, 'food');

  const chicken = result.transactions.find((t) => /chicken/i.test(t.merchant));
  assert.ok(chicken);
  assert.equal(chicken.category, 'food');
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

test('categorizer maps Indian merchants and vehicle plates accurately', () => {
  assert.equal(categorizeTransaction('Blinkit Grocery', 'debit'), 'groceries');
  assert.equal(categorizeTransaction('Uber India', 'debit'), 'transport');
  assert.equal(categorizeTransaction('AS01UC0620', 'debit'), 'transport');
  assert.equal(categorizeTransaction('Mr JAMAL SHEIKH', 'debit'), 'transfer');
  assert.equal(categorizeTransaction('Lallan pan shop', 'debit'), 'food');
  assert.equal(categorizeTransaction('Jio Prepaid Recharge', 'debit'), 'bills');
  assert.equal(categorizeTransaction('Apollo Pharmacy', 'debit'), 'health');
  assert.equal(categorizeTransaction('Netflix India', 'debit'), 'entertainment');
  assert.equal(categorizeTransaction('Amazon Pay India', 'debit'), 'shopping');
});

test('markDuplicates is count-aware for legitimate repeated same-day payments', () => {
  const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === 'gpay_scroll_real')!;
  const parsed = parseUpiScreenshotText(sample.getOcrText());

  const existing: Expense[] = [
    {
      id: 'exp_pan_1',
      merchant: 'MASTER PAN SHOP',
      amount: 13,
      type: 'debit',
      category: 'food',
      date: '2026-12-30',
      source: 'gpay',
      status: 'completed',
      fingerprint: buildFingerprint({
        date: '2026-12-30',
        amount: 13,
        type: 'debit',
        merchant: 'MASTER PAN SHOP',
      }),
      createdAt: new Date().toISOString(),
    },
  ];

  const checked = markDuplicates(parsed.transactions, existing, true);
  const panShops = checked.filter((t) => t.merchant === 'MASTER PAN SHOP');
  assert.equal(panShops.length, 3);
  assert.equal(panShops[0].isDuplicate, true);
  assert.equal(panShops[0].selected, false, '1st copy already saved in DB -> unchecked');
  assert.equal(panShops[1].selected, true, '2nd copy is new -> kept selected');
  assert.equal(panShops[2].selected, true, '3rd copy is new -> kept selected');
});

test('markDuplicates flags existing UTR duplicates', () => {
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

  const checked = markDuplicates(parsed.transactions, existing, true);
  const flaggedZomato = checked.find((t) => t.utr === '436598765432')!;
  assert.equal(flaggedZomato.isDuplicate, true);
  assert.equal(flaggedZomato.selected, false);
});

test('reconstructOcrRows merges separate ML Kit merchant and amount columns into proper rows', () => {
  const blocks = [
    {
      text: 'BIJOY DAS\n31 December\nBlinkit\n30 December',
      lines: [
        { text: 'BIJOY DAS', bounding: { top: 100, left: 80, width: 200, height: 32 } },
        { text: '31 December', bounding: { top: 145, left: 80, width: 180, height: 24 } },
        { text: 'Blinkit', bounding: { top: 220, left: 80, width: 140, height: 32 } },
        { text: '30 December', bounding: { top: 265, left: 80, width: 180, height: 24 } },
      ],
    },
    {
      text: '₹30\n₹297',
      lines: [
        { text: '₹30', bounding: { top: 102, left: 820, width: 90, height: 32 } },
        { text: '₹297', bounding: { top: 221, left: 810, width: 100, height: 32 } },
      ],
    },
  ];

  const reconstructed = reconstructOcrRows(blocks);
  assert.equal(
    reconstructed,
    'BIJOY DAS ₹30\n31 December\nBlinkit ₹297\n30 December'
  );
});

test('parses GPay OCR text when ML Kit drops or misreads the ₹ symbol', () => {
  const messyOcr = `Search transactions
2026
December 65,748.51
BIJOY DAS ?30
31 December
Partha pratim kalita 5,000
31 December
Blinkit 297
30 December
autope payment 1,068.60
solutions private lim...
30 December
MASTER PAN SHOP R13
30 December
AS01UC0620 ¥10
30 December`;

  const result = parseUpiScreenshotText(messyOcr);
  assert.equal(result.transactions.length, 6);

  assert.equal(result.transactions[0].merchant, 'BIJOY DAS');
  assert.equal(result.transactions[0].amount, 30);
  assert.equal(result.transactions[0].date, '2026-12-31');

  assert.equal(result.transactions[1].merchant, 'Partha pratim kalita');
  assert.equal(result.transactions[1].amount, 5000);

  assert.equal(result.transactions[2].merchant, 'Blinkit');
  assert.equal(result.transactions[2].amount, 297);
  assert.equal(result.transactions[2].category, 'groceries');

  assert.equal(result.transactions[3].merchant, 'autope payment solutions private lim...');
  assert.equal(result.transactions[3].amount, 1068.6);
  assert.equal(result.transactions[3].category, 'bills');

  assert.equal(result.transactions[4].merchant, 'MASTER PAN SHOP');
  assert.equal(result.transactions[4].amount, 13);

  assert.equal(result.transactions[5].merchant, 'AS01UC0620');
  assert.equal(result.transactions[5].amount, 10);
  assert.equal(result.transactions[5].category, 'transport');
});

test('auto-corrects ML Kit misreading ₹ as leading digit 7 across a GPay screenshot', () => {
  const sevenOcr = `Search transactions
2026
December 765,748.51
BIJOY DAS 730
31 December
Partha pratim kalita 75,000
31 December
Blinkit 7297
30 December
autope payment 71,068.60
solutions private lim...
30 December
MASTER PAN SHOP 713
30 December
AS01UC0620 710
30 December`;

  const result = parseUpiScreenshotText(sevenOcr);
  assert.equal(result.fixedRupeeSevenMisread, true);
  assert.equal(result.summaryTotal, 65748.51);
  assert.equal(result.transactions.length, 6);

  assert.equal(result.transactions[0].amount, 30);
  assert.equal(result.transactions[1].amount, 5000);
  assert.equal(result.transactions[2].amount, 297);
  assert.equal(result.transactions[3].amount, 1068.6);
  assert.equal(result.transactions[4].amount, 13);
  assert.equal(result.transactions[5].amount, 10);
});

test('does NOT falsely strip leading 7 from normal small batches with ₹70 or ₹75', () => {
  const normalOcr = `Search transactions
2026
Diganta Paratha 70
30 December
Chai Shop 75
30 December
Blinkit 200
30 December`;

  const result = parseUpiScreenshotText(normalOcr);
  assert.equal(result.fixedRupeeSevenMisread, false);
  assert.equal(result.transactions.length, 3);
  assert.equal(result.transactions[0].amount, 70);
  assert.equal(result.transactions[1].amount, 75);
  assert.equal(result.transactions[2].amount, 200);
});

test('Screenshot 1 (GPay, no monthly header): fixes ₹→7 including Partha 75,000 -> 5000 and autope 71,068.60 -> 1068.6', () => {
  const ocr = `Search transactions
Status
Payment method
Date
Navajit Barman 726
31 December
Airtel 7349
31 December
BIJOY DAS 730
31 December
Partha pratim kalita 75,000
31 December
Blinkit 7297
30 December
Lallan pan shop 7115
30 December
Mr JAMAL SHEIKH 713
30 December
RUMI BEGUM 790
30 December
Rishi Mazumdar 754
30 December
autope payment 71,068.60
solutions private lim...
30 December`;

  const result = parseUpiScreenshotText(ocr, { defaultDate: '2026-12-31' });
  assert.equal(result.source, 'gpay');
  assert.equal(result.fixedRupeeSevenMisread, true);
  assert.equal(result.transactions.length, 10);

  const expected = [
    ['Navajit Barman', 26, '2026-12-31'],
    ['Airtel', 349, '2026-12-31'],
    ['BIJOY DAS', 30, '2026-12-31'],
    ['Partha pratim kalita', 5000, '2026-12-31'],
    ['Blinkit', 297, '2026-12-30'],
    ['Lallan pan shop', 115, '2026-12-30'],
    ['Mr JAMAL SHEIKH', 13, '2026-12-30'],
    ['RUMI BEGUM', 90, '2026-12-30'],
    ['Rishi Mazumdar', 54, '2026-12-30'],
    ['autope payment solutions private lim...', 1068.6, '2026-12-30'],
  ] as const;

  expected.forEach(([merchant, amount, date], idx) => {
    assert.equal(result.transactions[idx].merchant, merchant);
    assert.equal(result.transactions[idx].amount, amount);
    assert.equal(result.transactions[idx].date, date);
  });
});

test('Screenshot 2 (PhonePe dark mode): parses DEC 2026 summary, 1 day ago, Payment to, AUTOPAY, credits, and mixed ₹/7', () => {
  const ocr = `History
My Statements
Search
DEC 2026 + ₹33,353 >
Paid to
Gobind Fast Food 2 710
1 day ago Debited from
Paid to
Govind fast food 2 770
1 day ago Debited from
Paid to
AJAY CHOUDHARY 72,000
1 day ago Debited from
Received from
NONIE K AWOMI + 7500
28 Dec Credited to
Received from
NONIE K AWOMI + 7500
27 Dec Credited to
Received from
NONIE K AWOMI + 71,000
26 Dec Credited to
Paid to
IIT Hiranmoyee 750
25 Dec Debited from
Payment to
AUTOPAY
Netflix 7499
24 Dec Debited from
Received from
KV Raghu V2 + ₹5,000
23 Dec Credited to
Received from
NONIE K AWOMI + 7600
22 Dec Credited to
Received from
NONIE K AWOMI + ₹1,000
21 Dec Credited to`;

  const result = parseUpiScreenshotText(ocr, { defaultDate: '2026-12-31' });
  assert.equal(result.source, 'phonepe');
  assert.equal(result.summaryTotal, 33353);
  assert.equal(result.fixedRupeeSevenMisread, true);
  assert.equal(result.transactions.length, 11);

  const expected = [
    ['Gobind Fast Food 2', 10, 'debit', '2026-12-30'],
    ['Govind fast food 2', 70, 'debit', '2026-12-30'],
    ['AJAY CHOUDHARY', 2000, 'debit', '2026-12-30'],
    ['NONIE K AWOMI', 500, 'credit', '2026-12-28'],
    ['NONIE K AWOMI', 500, 'credit', '2026-12-27'],
    ['NONIE K AWOMI', 1000, 'credit', '2026-12-26'],
    ['IIT Hiranmoyee', 50, 'debit', '2026-12-25'],
    ['Netflix', 499, 'debit', '2026-12-24'],
    ['KV Raghu V2', 5000, 'credit', '2026-12-23'],
    ['NONIE K AWOMI', 600, 'credit', '2026-12-22'],
    ['NONIE K AWOMI', 1000, 'credit', '2026-12-21'],
  ] as const;

  expected.forEach(([merchant, amount, type, date], idx) => {
    assert.equal(result.transactions[idx].merchant, merchant);
    assert.equal(result.transactions[idx].amount, amount);
    assert.equal(result.transactions[idx].type, type);
    assert.equal(result.transactions[idx].date, date);
  });
});

test('Screenshot 3 (GPay scrolling): skips header 765,748.51 and fixes every 7-prefixed amount including 75,000 and 71,068.60', () => {
  const ocr = `Search transactions
Status
Payment method
Date
2026
December 765,748.51
BIJOY DAS 730
31 December
Partha pratim kalita 75,000
31 December
Blinkit 7297
30 December
Lallan pan shop 7115
30 December
Mr JAMAL SHEIKH 713
30 December
RUMI BEGUM 790
30 December
Rishi Mazumdar 754
30 December
autope payment 71,068.60
solutions private lim...
30 December
AS01UC0620 710
30 December
MASTER PAN SHOP 713
30 December
Zudio Guwahati W046 7597
Conversion Z654
30 December
MASTER PAN SHOP 713
30 December
MASTER PAN SHOP 713
30 December
MALATI MANI DAS 715
30 December
Diganta Paratha 770
30 December
Kabil Chicken Shop 7280
30 December`;

  const result = parseUpiScreenshotText(ocr, { defaultDate: '2026-12-31' });
  assert.equal(result.source, 'gpay');
  assert.equal(result.summaryTotal, 65748.51);
  assert.equal(result.fixedRupeeSevenMisread, true);
  assert.equal(result.transactions.length, 16);

  assert.equal(result.transactions[0].amount, 30);
  assert.equal(result.transactions[1].amount, 5000);
  assert.equal(result.transactions[7].amount, 1068.6);
  assert.equal(result.transactions[10].amount, 597);
  assert.equal(result.transactions[14].amount, 70);
  assert.equal(result.transactions[15].amount, 280);
});

test('always_strip_leading_seven mode strips leading 7 even on small 2-row batches', () => {
  const smallOcr = `Search transactions
2026
BIJOY DAS 730
31 December
Partha pratim kalita 75,000
31 December`;

  const result = parseUpiScreenshotText(smallOcr, {
    defaultDate: '2026-12-31',
    rupeeDetectionMode: 'always_strip_leading_seven',
  });
  assert.equal(result.fixedRupeeSevenMisread, true);
  assert.equal(result.transactions.length, 2);
  assert.equal(result.transactions[0].amount, 30);
  assert.equal(result.transactions[1].amount, 5000);
});






