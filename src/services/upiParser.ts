import { categorizeTransaction } from './categorizer';
import { buildFingerprint } from './deduplicator';
import type {
  ParsedTransaction,
  PaymentApp,
  TransactionStatus,
  TransactionType,
} from '../types';
import { generateId, getTodayISO, getYesterdayISO } from '../utils/format';

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const AMOUNT_REGEX = /([+-]\s*)?(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const SIGNED_AMOUNT_ONLY_REGEX = /^([+-])\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/;
const TIME_REGEX = /\b(\d{1,2}:\d{2}\s*(?:am|pm))\b/i;
const UTR_REGEX = /(?:utr|upi\s*(?:ref|transaction)?\s*(?:id|no\.?)?|ref\s*no\.?)[:\s#]*([0-9]{10,16})/i;
const DATE_DMY_REGEX = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*,?\s*(\d{2,4})?\b/i;
const DATE_MDY_REGEX = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{2,4})?\b/i;
const DATE_SLASH_REGEX = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/;

const NOISE_PATTERNS = [
  /^transaction history$/i,
  /^search transactions?$/i,
  /^filter(s)?$/i,
  /^month$/i,
  /^categories$/i,
  /^download statement$/i,
  /^check balance$/i,
  /^show more$/i,
  /^see all$/i,
  /^home$/i,
  /^wealth$/i,
  /^history$/i,
  /^insurance$/i,
  /^my money$/i,
  /^debited from/i,
  /^credited to/i,
  /^paid via/i,
  /^bank\s*\d{4}$/i,
  /^\*{2,}\s*\d{4}$/,
  /^xx+\s*\d{4}$/i,
];

export function detectPaymentApp(rawText: string): PaymentApp {
  const lower = rawText.toLowerCase();
  const phonePeHints = [
    'phonepe',
    'paid to',
    'received from',
    'debited from',
    'credited to',
    'download statement',
    'wealth',
    'utr',
  ];
  const gpayHints = [
    'google pay',
    'gpay',
    'googlepay',
    'show transaction history',
    'upi transaction id',
    'completed',
    'money sent',
    'money received',
  ];

  const phonePeScore = phonePeHints.reduce((s, h) => s + (lower.includes(h) ? 1 : 0), 0);
  const gpayScore = gpayHints.reduce((s, h) => s + (lower.includes(h) ? 1 : 0), 0);

  if (phonePeScore === 0 && gpayScore === 0) return 'other';
  return phonePeScore >= gpayScore ? 'phonepe' : 'gpay';
}

export function parseDateFromLine(line: string, fallbackISO: string): string | null {
  const lower = line.toLowerCase();
  if (/\btoday\b/.test(lower)) return getTodayISO();
  if (/\byesterday\b/.test(lower)) return getYesterdayISO();

  const currentYear = new Date().getFullYear();

  const dmy = line.match(DATE_DMY_REGEX);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = MONTH_MAP[dmy[2].toLowerCase()];
    let year = dmy[3] ? Number(dmy[3]) : currentYear;
    if (year < 100) year += 2000;
    if (month !== undefined && day >= 1 && day <= 31) {
      return toISODate(year, month, day);
    }
  }

  const mdy = line.match(DATE_MDY_REGEX);
  if (mdy) {
    const month = MONTH_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    let year = mdy[3] ? Number(mdy[3]) : currentYear;
    if (year < 100) year += 2000;
    if (month !== undefined && day >= 1 && day <= 31) {
      return toISODate(year, month, day);
    }
  }

  const slash = line.match(DATE_SLASH_REGEX);
  if (slash) {
    const day = Number(slash[1]);
    const month = Number(slash[2]) - 1;
    let year = Number(slash[3]);
    if (year < 100) year += 2000;
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return toISODate(year, month, day);
    }
  }

  return fallbackISO === '' ? null : null;
}

function toISODate(year: number, monthZeroIndexed: number, day: number): string {
  return `${year}-${String(monthZeroIndexed + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseAmount(line: string): { amount: number; sign?: '+' | '-' } | null {
  const m = line.match(AMOUNT_REGEX);
  if (m) {
    const rawNum = m[2].replace(/,/g, '');
    const amount = parseFloat(rawNum);
    if (!isNaN(amount) && amount > 0 && amount < 10000000) {
      const signChar = m[1]?.trim();
      const sign = signChar === '+' || signChar === '-' ? signChar : undefined;
      return { amount, sign };
    }
  }

  const signedOnly = line.trim().match(SIGNED_AMOUNT_ONLY_REGEX);
  if (signedOnly) {
    const amount = parseFloat(signedOnly[2].replace(/,/g, ''));
    if (!isNaN(amount) && amount > 0) {
      return { amount, sign: signedOnly[1] as '+' | '-' };
    }
  }
  return null;
}

function detectStatus(blockText: string): TransactionStatus {
  const lower = blockText.toLowerCase();
  if (/\b(failed|declined|cancelled|canceled|unsuccessful)\b/.test(lower)) return 'failed';
  if (/\b(pending|processing|awaiting)\b/.test(lower)) return 'pending';
  if (/\b(refunded|reversed)\b/.test(lower)) return 'refunded';
  return 'completed';
}

function cleanMerchantName(raw: string): string {
  return raw
    .replace(/^(paid to|sent to|received from|money sent to|money received from|to|from)\s+/i, '')
    .replace(/\b(upi|completed|failed|pending|refunded|debited|credited)\b/gi, '')
    .replace(/[+-]?\s*(?:₹|rs\.?|inr)\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi, '')
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-:•|,\s]+|[-:•|,\s]+$/g, '')
    .trim();
}

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 2) return true;
  if (/^\d{1,2}:\d{2}\s*(am|pm)?$/i.test(trimmed)) return true;
  if (/^\d{1,2}%$/.test(trimmed)) return true; // battery indicator
  return NOISE_PATTERNS.some((rx) => rx.test(trimmed));
}

function inferType(contextText: string, sign?: '+' | '-'): TransactionType {
  if (sign === '+') return 'credit';
  if (sign === '-') return 'debit';
  const lower = contextText.toLowerCase();
  if (
    /\b(received from|credited|cashback|refund|refunded|salary|money received|deposited)\b/.test(
      lower
    )
  ) {
    return 'credit';
  }
  return 'debit';
}

export interface ParseOptions {
  defaultDate?: string;
  sourceOverride?: PaymentApp;
  autoExcludeFailed?: boolean;
}

/**
 * Parses raw OCR text extracted from a GPay or PhonePe payment history screenshot
 * into structured transactions ready for user review and deduplication.
 */
export function parseUpiScreenshotText(
  rawText: string,
  options: ParseOptions = {}
): { source: PaymentApp; transactions: ParsedTransaction[] } {
  const defaultDate = options.defaultDate ?? getTodayISO();
  const autoExcludeFailed = options.autoExcludeFailed ?? true;
  const source = options.sourceOverride ?? detectPaymentApp(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const transactions: ParsedTransaction[] = [];
  let activeDate = defaultDate;
  const usedMerchantIndices = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Update running date header when a standalone date line appears
    const lineDate = parseDateFromLine(line, '');
    const amtInfo = parseAmount(line);

    if (lineDate && !amtInfo && line.length <= 28) {
      activeDate = lineDate;
      continue;
    }

    if (!amtInfo) continue;

    // Look around the amount line to gather merchant, date, time, status, and UTR
    const prevLine = i > 0 ? lines[i - 1] : '';
    const prevPrevLine = i > 1 ? lines[i - 2] : '';
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    const nextNextLine = i + 2 < lines.length ? lines[i + 2] : '';

    // Check if next lines belong to a completely new amount entry
    const nextHasAmt = nextLine ? parseAmount(nextLine) !== null : false;
    const nextNextHasAmt = nextNextLine ? parseAmount(nextNextLine) !== null : false;

    const contextLines = [
      !usedMerchantIndices.has(i - 1) ? prevLine : '',
      line,
      !nextHasAmt ? nextLine : '',
      !nextHasAmt && !nextNextHasAmt ? nextNextLine : '',
    ].filter(Boolean);
    const contextText = contextLines.join(' ');

    // Find best merchant candidate:
    // 1. Same line minus amount (common in GPay: "Zomato ₹349")
    // 2. Previous line (common in PhonePe: "Paid to Zomato" -> "₹349")
    // 3. Next line if not a date/status
    let merchant = cleanMerchantName(line);
    if (merchant.length < 2 && prevLine && !isNoiseLine(prevLine) && !usedMerchantIndices.has(i - 1)) {
      const candidate = cleanMerchantName(prevLine);
      if (candidate.length >= 2 && !parseDateFromLine(prevLine, '')) {
        merchant = candidate;
        usedMerchantIndices.add(i - 1);
      }
    }
    if (
      merchant.length < 2 &&
      prevPrevLine &&
      !isNoiseLine(prevPrevLine) &&
      !parseDateFromLine(prevPrevLine, '') &&
      !parseAmount(prevPrevLine) &&
      !usedMerchantIndices.has(i - 2)
    ) {
      const candidate = cleanMerchantName(prevPrevLine);
      if (candidate.length >= 2) {
        merchant = candidate;
        usedMerchantIndices.add(i - 2);
      }
    }
    if (merchant.length < 2 && nextLine && !nextHasAmt && !isNoiseLine(nextLine)) {
      const candidate = cleanMerchantName(nextLine);
      if (candidate.length >= 2 && !parseDateFromLine(nextLine, '')) {
        merchant = candidate;
        usedMerchantIndices.add(i + 1);
      }
    }

    if (!merchant) merchant = 'UPI Payment';

    const txDate =
      parseDateFromLine(contextText, '') ??
      lineDate ??
      activeDate;

    const timeMatch = contextText.match(TIME_REGEX);
    const utrMatch = contextText.match(UTR_REGEX);
    const status = detectStatus(contextText);
    const type = inferType(contextText, amtInfo.sign);
    const category = categorizeTransaction(merchant, type, contextText);

    // Estimate confidence score
    let confidence = 0.55;
    if (merchant !== 'UPI Payment') confidence += 0.2;
    if (timeMatch || parseDateFromLine(contextText, '')) confidence += 0.1;
    if (utrMatch) confidence += 0.1;
    if (status !== 'completed') confidence += 0.05;
    confidence = Math.min(0.99, Number(confidence.toFixed(2)));

    const fingerprint = buildFingerprint({
      date: txDate,
      amount: amtInfo.amount,
      type,
      merchant,
      utr: utrMatch?.[1],
    });

    const isFailedOrPending = status === 'failed' || status === 'pending';

    transactions.push({
      tempId: generateId('tmp'),
      merchant,
      amount: amtInfo.amount,
      type,
      category,
      date: txDate,
      time: timeMatch?.[1]?.toUpperCase(),
      source,
      status,
      utr: utrMatch?.[1],
      confidence,
      rawText: contextText,
      fingerprint,
      isDuplicate: false,
      selected: isFailedOrPending && autoExcludeFailed ? false : true,
    });
  }

  return { source, transactions };
}

/**
 * Converts structured transactions returned by a Vision AI OCR endpoint
 * into ParsedTransaction items ready for review and deduplication.
 */
export function normalizeStructuredTransactions(
  items: Array<{
    merchant: string;
    amount: number;
    type: TransactionType;
    date?: string;
    time?: string;
    status?: TransactionStatus;
    utr?: string;
    source?: PaymentApp;
  }>,
  fallbackSource: PaymentApp,
  options: ParseOptions = {}
): ParsedTransaction[] {
  const defaultDate = options.defaultDate ?? getTodayISO();
  const autoExcludeFailed = options.autoExcludeFailed ?? true;

  return items
    .filter((item) => typeof item.amount === 'number' && item.amount > 0)
    .map((item) => {
      const merchant = item.merchant?.trim() || 'UPI Payment';
      const type: TransactionType = item.type === 'credit' ? 'credit' : 'debit';
      const status: TransactionStatus = item.status ?? 'completed';
      const date = item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : defaultDate;
      const source = item.source ?? fallbackSource;
      const category = categorizeTransaction(merchant, type);
      const fingerprint = buildFingerprint({
        date,
        amount: item.amount,
        type,
        merchant,
        utr: item.utr,
      });

      const isFailedOrPending = status === 'failed' || status === 'pending';

      return {
        tempId: generateId('tmp'),
        merchant,
        amount: item.amount,
        type,
        category,
        date,
        time: item.time,
        source,
        status,
        utr: item.utr,
        confidence: 0.94,
        rawText: `${merchant} ${item.amount} ${status}`,
        fingerprint,
        isDuplicate: false,
        selected: isFailedOrPending && autoExcludeFailed ? false : true,
      };
    });
}
