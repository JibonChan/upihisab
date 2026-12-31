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

const MONTH_NAMES_REGEX =
  /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)$/i;
const YEAR_ONLY_REGEX = /^(20\d{2})$/;

// Matches ₹, Rs., INR, plus common ML Kit Latin OCR misreads for ₹ (?, ¥, ₺, €, £, R, or "7 " with space)
const AMOUNT_REGEX = /([+-]\s*)?(?:₹|rs\.?|inr|¥|₺|€|£|\?|\bR(?=\s*[0-9])|(?<=\s)7(?=\s+[0-9]))\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const SIGNED_AMOUNT_ONLY_REGEX = /^([+-])\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/;
// Matches a trailing amount with NO currency symbol at end of a merchant line (e.g. "BIJOY DAS 30", "Blinkit 297", "autope payment 1,068.60")
const TRAILING_AMOUNT_REGEX = /^(.+?)\s+([+-])?((?:[0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(?:\.[0-9]{1,2})?)\s*$/;
const STANDALONE_NUMBER_REGEX = /^([+-])?((?:[0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(?:\.[0-9]{1,2})?)$/;
const TIME_REGEX = /\b(\d{1,2}:\d{2}\s*(?:am|pm))\b/i;
const UTR_REGEX = /(?:utr|upi\s*(?:ref|transaction)?\s*(?:id|no\.?)?|ref\s*no\.?)[:\s#]*([0-9]{10,16})/i;
const DATE_DMY_REGEX =
  /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*,?\s*(\d{2,4})?\b/i;
const DATE_MDY_REGEX =
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s*(\d{2,4})?\b/i;
const DATE_SLASH_REGEX = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/;

const NOISE_PATTERNS = [
  /^transaction history$/i,
  /^search transactions?$/i,
  /^status\s*[▼v]?$/i,
  /^payment method\s*[▼v]?$/i,
  /^date\s*[▼v]?$/i,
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
  /^\d{1,2}%$/,
  /^\d{1,2}:\d{2}\s*(am|pm)?$/i,
  /^[A-Z]$/, // GPay circular avatar single-letter initial read by OCR
  YEAR_ONLY_REGEX,
  MONTH_NAMES_REGEX,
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
    'search transactions',
    'payment method',
    'upi transaction id',
    'completed',
    'money sent',
    'money received',
  ];

  const phonePeScore = phonePeHints.reduce((s, h) => s + (lower.includes(h) ? 1 : 0), 0);
  const gpayScore = gpayHints.reduce((s, h) => s + (lower.includes(h) ? 1 : 0), 0);

  if (phonePeScore === 0 && gpayScore === 0) return 'other';
  return phonePeScore > gpayScore ? 'phonepe' : 'gpay';
}

export function parseDateFromLine(
  line: string,
  fallbackYear = new Date().getFullYear()
): string | null {
  const lower = line.toLowerCase();
  if (/\btoday\b/.test(lower)) return getTodayISO();
  if (/\byesterday\b/.test(lower)) return getYesterdayISO();

  const dmy = line.match(DATE_DMY_REGEX);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = MONTH_MAP[dmy[2].toLowerCase()];
    let year = dmy[3] ? Number(dmy[3]) : fallbackYear;
    if (year < 100) year += 2000;
    if (month !== undefined && day >= 1 && day <= 31) {
      return toISODate(year, month, day);
    }
  }

  const mdy = line.match(DATE_MDY_REGEX);
  if (mdy) {
    const month = MONTH_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    let year = mdy[3] ? Number(mdy[3]) : fallbackYear;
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

  return null;
}

function toISODate(year: number, monthZeroIndexed: number, day: number): string {
  return `${year}-${String(monthZeroIndexed + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Strips a leading `7` when it came from ML Kit misreading the `₹` symbol on a
 * comma-grouped monthly summary like `765,748.51` (3 digits before first comma is
 * impossible in Indian numbering) or when explicitly flagged as batch-wide `₹ -> 7`.
 */
function stripLeadingRupeeSeven(numStr: string): string | null {
  const cleaned = numStr.replace(/,/g, '');
  if (!cleaned.startsWith('7')) return null;
  const stripped = cleaned.slice(1);
  if (!stripped || Number(stripped) <= 0 || isNaN(Number(stripped))) return null;
  return stripped;
}

function parseAmount(
  line: string,
  allowSymbolLess = false
): { amount: number; sign?: '+' | '-'; matchedRaw?: string; hasExplicitCurrency: boolean } | null {
  const m = line.match(AMOUNT_REGEX);
  if (m) {
    const rawNum = m[2].replace(/,/g, '');
    const amount = parseFloat(rawNum);
    if (!isNaN(amount) && amount > 0 && amount < 10000000) {
      const signChar = m[1]?.trim();
      const sign = signChar === '+' || signChar === '-' ? signChar : undefined;
      return { amount, sign, matchedRaw: m[0], hasExplicitCurrency: true };
    }
  }

  const signedOnly = line.trim().match(SIGNED_AMOUNT_ONLY_REGEX);
  if (signedOnly) {
    const amount = parseFloat(signedOnly[2].replace(/,/g, ''));
    if (!isNaN(amount) && amount > 0) {
      return {
        amount,
        sign: signedOnly[1] as '+' | '-',
        matchedRaw: signedOnly[0],
        hasExplicitCurrency: false,
      };
    }
  }

  if (allowSymbolLess && !YEAR_ONLY_REGEX.test(line.trim())) {
    const trimmed = line.trim();
    const standalone = trimmed.match(STANDALONE_NUMBER_REGEX);
    if (standalone) {
      const numStr = standalone[2].replace(/,/g, '');
      const amount = parseFloat(numStr);
      if (!isNaN(amount) && amount > 0 && amount < 10000000 && !/^20\d{2}$/.test(numStr)) {
        return {
          amount,
          sign: standalone[1] as '+' | '-' | undefined,
          matchedRaw: standalone[0],
          hasExplicitCurrency: false,
        };
      }
    }

    const trailing = trimmed.match(TRAILING_AMOUNT_REGEX);
    if (trailing) {
      const merchantPart = trailing[1].trim();
      const numStr = trailing[3].replace(/,/g, '');
      const amount = parseFloat(numStr);
      if (
        merchantPart.length >= 2 &&
        !MONTH_NAMES_REGEX.test(merchantPart) &&
        !isNaN(amount) &&
        amount > 0 &&
        amount < 10000000 &&
        !/^20\d{2}$/.test(numStr)
      ) {
        return {
          amount,
          sign: trailing[2] as '+' | '-' | undefined,
          matchedRaw: `${trailing[2] ?? ''}${trailing[3]}`,
          hasExplicitCurrency: false,
        };
      }
    }
  }

  return null;
}

function isMonthlySummaryLine(line: string, prevLine = ''): { isSummary: boolean; amount?: number } {
  const monthWithNum = line
    .trim()
    .match(/^(?:20\d{2}\s+)?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\s+(?:₹|rs\.?|inr|¥|₺|€|£|\?)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)$/i);

  if (monthWithNum) {
    const rawNum = monthWithNum[2].trim();
    const hasExplicitCurrency = /(?:₹|rs\.?|inr|¥|₺|€|£|\?)/i.test(line);
    let resolvedAmount = parseFloat(rawNum.replace(/,/g, ''));
    if (!hasExplicitCurrency && /^7\d{2},/.test(rawNum)) {
      const stripped = stripLeadingRupeeSeven(rawNum);
      if (stripped) resolvedAmount = parseFloat(stripped);
    }
    if (!isNaN(resolvedAmount) && resolvedAmount > 0) {
      return { isSummary: true, amount: resolvedAmount };
    }
  }

  const amt = parseAmount(line, true);
  if (!amt) return { isSummary: false };
  const withoutAmt = line
    .replace(AMOUNT_REGEX, '')
    .replace(/[+-]?\s*(?:[0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(?:\.[0-9]{1,2})?\s*$/, '')
    .replace(/20\d{2}/g, '')
    .trim();

  // e.g. standalone "₹65,748.51" or "765,748.51" right after "December"
  if (withoutAmt === '' && MONTH_NAMES_REGEX.test(prevLine.trim())) {
    let resolvedAmount = amt.amount;
    if (!amt.hasExplicitCurrency && amt.matchedRaw && /^7\d{2},/.test(amt.matchedRaw.trim())) {
      const stripped = stripLeadingRupeeSeven(amt.matchedRaw.trim());
      if (stripped) resolvedAmount = parseFloat(stripped);
    }
    return { isSummary: true, amount: resolvedAmount };
  }
  return { isSummary: false };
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
    .replace(/[+-]?\s*(?:₹|rs\.?|inr|¥|₺|€|£|\?|\bR(?=\s*[0-9]))\s*[0-9][0-9,]*(?:\.[0-9]{1,2})?/gi, '')
    .replace(/\s+7\s+[0-9][0-9,]*(?:\.[0-9]{1,2})?\s*$/, '')
    .replace(/\s+[+-]?(?:[0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(?:\.[0-9]{1,2})?\s*$/, '')
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-:•|,\s]+|[-:•|,\s]+$/g, '')
    .trim();
}

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length < 2) return true;
  return NOISE_PATTERNS.some((rx) => rx.test(trimmed));
}

function isStandaloneDateLine(line: string, fallbackYear: number): boolean {
  const d = parseDateFromLine(line, fallbackYear);
  return Boolean(d && !parseAmount(line, false) && line.length <= 28);
}

function isContinuationMerchantLine(line: string, fallbackYear: number): boolean {
  if (!line || isNoiseLine(line)) return false;
  if (parseAmount(line, false)) return false;
  if (parseDateFromLine(line, fallbackYear)) return false;
  if (TIME_REGEX.test(line) || UTR_REGEX.test(line)) return false;
  if (/^(completed|failed|pending|refunded|declined|processing)$/i.test(line.trim())) {
    return false;
  }
  return true;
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

export interface ParseResult {
  source: PaymentApp;
  transactions: ParsedTransaction[];
  /** Monthly summary total header detected on GPay screens (e.g. December ₹65,748.51) */
  summaryTotal?: number;
  /** True when the parser automatically fixed ML Kit reading ₹ as leading digit `7` */
  fixedRupeeSevenMisread?: boolean;
}

/**
 * Parses raw OCR text extracted from a GPay or PhonePe payment history screenshot
 * (including GPay dark-mode scrolling screenshots with monthly headers, wrapped merchant
 * names, ML Kit `₹ -> 7` misreads, and repeated same-day payments).
 */
export function parseUpiScreenshotText(
  rawText: string,
  options: ParseOptions = {}
): ParseResult {
  const defaultDate = options.defaultDate ?? getTodayISO();
  const autoExcludeFailed = options.autoExcludeFailed ?? true;
  const source = options.sourceOverride ?? detectPaymentApp(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const draft: Array<{
    tx: ParsedTransaction;
    hasExplicitCurrency: boolean;
    rawNumStr: string;
  }> = [];

  let activeYear = Number(defaultDate.slice(0, 4)) || new Date().getFullYear();
  let activeDate = defaultDate;
  let summaryTotal: number | undefined;
  const consumedIndices = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const prevLine = i > 0 ? lines[i - 1] : '';

    // Capture header year like "2026"
    if (YEAR_ONLY_REGEX.test(line)) {
      activeYear = Number(line);
      continue;
    }

    // Skip monthly summary totals like "December ₹65,748.51" or "December 765,748.51"
    const summaryCheck = isMonthlySummaryLine(line, prevLine);
    if (summaryCheck.isSummary) {
      summaryTotal = summaryCheck.amount;
      consumedIndices.add(i);
      continue;
    }

    // Update running date header when a standalone date line appears
    const lineDate = parseDateFromLine(line, activeYear);
    const nextLinePreview = i + 1 < lines.length ? lines[i + 1] : '';
    const nextNextLinePreview = i + 2 < lines.length ? lines[i + 2] : '';
    const hasDateAnchorBelow =
      !isNoiseLine(line) &&
      !lineDate &&
      (isStandaloneDateLine(nextLinePreview, activeYear) ||
        isStandaloneDateLine(nextNextLinePreview, activeYear));
    const amtInfo = parseAmount(line, hasDateAnchorBelow);

    if (lineDate && !parseAmount(line, false) && line.length <= 28) {
      activeDate = lineDate;
      continue;
    }

    if (!amtInfo) continue;

    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    const nextNextLine = i + 2 < lines.length ? lines[i + 2] : '';
    const nextHasAmt = nextLine ? parseAmount(nextLine, false) !== null : false;
    const nextNextHasAmt = nextNextLine ? parseAmount(nextNextLine, false) !== null : false;

    let merchant = cleanMerchantName(line);

    // GPay wrapped merchant line right BELOW the amount line (before the date line)
    if (
      merchant.length >= 2 &&
      !nextHasAmt &&
      isContinuationMerchantLine(nextLine, activeYear) &&
      !consumedIndices.has(i + 1)
    ) {
      const looksLikeNextRowHeader =
        nextHasAmt ||
        nextLine.toLowerCase().startsWith('paid to') ||
        nextLine.toLowerCase().startsWith('received from');
      const nextIsFollowedByDateOrEnd =
        !nextNextLine ||
        isStandaloneDateLine(nextNextLine, activeYear) ||
        TIME_REGEX.test(nextNextLine) ||
        UTR_REGEX.test(nextNextLine);
      if (!looksLikeNextRowHeader && nextIsFollowedByDateOrEnd) {
        merchant = `${merchant} ${cleanMerchantName(nextLine)}`.trim();
        consumedIndices.add(i + 1);
      }
    }

    // PhonePe / stacked format: merchant sits on the PREVIOUS line
    if (
      merchant.length < 2 &&
      prevLine &&
      !isNoiseLine(prevLine) &&
      !consumedIndices.has(i - 1) &&
      !parseDateFromLine(prevLine, activeYear)
    ) {
      const candidate = cleanMerchantName(prevLine);
      if (candidate.length >= 2) {
        merchant = candidate;
        consumedIndices.add(i - 1);
      }
    }

    // Two lines back if separated by noise (e.g. single-letter avatar)
    const prevPrevLine = i > 1 ? lines[i - 2] : '';
    if (
      merchant.length < 2 &&
      prevPrevLine &&
      !isNoiseLine(prevPrevLine) &&
      !consumedIndices.has(i - 2) &&
      !parseDateFromLine(prevPrevLine, activeYear) &&
      !parseAmount(prevPrevLine, false)
    ) {
      const candidate = cleanMerchantName(prevPrevLine);
      if (candidate.length >= 2) {
        merchant = candidate;
        consumedIndices.add(i - 2);
      }
    }

    // Fallback: merchant on the NEXT line
    if (
      merchant.length < 2 &&
      nextLine &&
      !nextHasAmt &&
      !isNoiseLine(nextLine) &&
      !parseDateFromLine(nextLine, activeYear)
    ) {
      const candidate = cleanMerchantName(nextLine);
      if (candidate.length >= 2) {
        merchant = candidate;
        consumedIndices.add(i + 1);
      }
    }

    if (!merchant) merchant = 'UPI Payment';

    const forwardContextLines = [
      line,
      !nextHasAmt ? nextLine : '',
      !nextHasAmt && !nextNextHasAmt ? nextNextLine : '',
    ].filter(Boolean);
    const forwardContext = forwardContextLines.join(' ');
    const ownRowDate =
      lineDate ??
      parseDateFromLine(nextLine, activeYear) ??
      (!nextHasAmt ? parseDateFromLine(nextNextLine, activeYear) : null);

    const txDate = ownRowDate ?? activeDate;

    const fullContext = [
      !consumedIndices.has(i - 1) ? prevLine : '',
      ...forwardContextLines,
    ]
      .filter(Boolean)
      .join(' ');

    const timeMatch = forwardContext.match(TIME_REGEX) ?? fullContext.match(TIME_REGEX);
    const utrMatch = forwardContext.match(UTR_REGEX) ?? fullContext.match(UTR_REGEX);
    const status = detectStatus(forwardContext);
    const type = inferType(
      `${merchant} ${!consumedIndices.has(i - 1) ? prevLine : ''} ${forwardContext}`,
      amtInfo.sign
    );
    const category = categorizeTransaction(merchant, type, forwardContext);

    let confidence = 0.6;
    if (merchant !== 'UPI Payment') confidence += 0.2;
    if (ownRowDate || timeMatch) confidence += 0.1;
    if (utrMatch) confidence += 0.08;
    confidence = Math.min(0.99, Number(confidence.toFixed(2)));

    const fingerprint = buildFingerprint({
      date: txDate,
      amount: amtInfo.amount,
      type,
      merchant,
      utr: utrMatch?.[1],
    });

    const isFailedOrPending = status === 'failed' || status === 'pending';

    draft.push({
      hasExplicitCurrency: amtInfo.hasExplicitCurrency,
      rawNumStr: (amtInfo.matchedRaw ?? '').replace(/^[+-]\s*/, '').trim(),
      tx: {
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
        rawText: fullContext,
        fingerprint,
        isDuplicate: false,
        selected: isFailedOrPending && autoExcludeFailed ? false : true,
      },
    });

    consumedIndices.add(i);
  }

  // Statistical detection for ML Kit globally misreading `₹` as leading digit `7`
  // Only triggers when:
  //   1. At least 5 rows lack an explicit currency symbol
  //   2. At least 80% of those rows start with `7` (p < 0.001 by coincidence)
  //   3. The OCR did NOT already recognize real `₹` symbols cleanly elsewhere
  const explicitRupeeCount = draft.filter((d) => d.hasExplicitCurrency).length;
  const implicitCurrencyRows = draft.filter((d) => !d.hasExplicitCurrency);
  const leadingSevenRows = implicitCurrencyRows.filter((d) => {
    const clean = d.rawNumStr.replace(/,/g, '');
    return clean.startsWith('7') && clean.length >= 2 && Number(clean.slice(1)) > 0;
  });

  const shouldFixBatchSeven =
    explicitRupeeCount <= 1 &&
    implicitCurrencyRows.length >= 5 &&
    leadingSevenRows.length / implicitCurrencyRows.length >= 0.8;

  let fixedRupeeSevenMisread = false;

  const transactions = draft.map((entry) => {
    const clean = entry.rawNumStr.replace(/,/g, '');
    if (
      shouldFixBatchSeven &&
      !entry.hasExplicitCurrency &&
      clean.startsWith('7') &&
      clean.length >= 2 &&
      !/^70+$/.test(clean)
    ) {
      const stripped = stripLeadingRupeeSeven(entry.rawNumStr);
      if (stripped) {
        const nextAmount = parseFloat(stripped);
        if (!isNaN(nextAmount) && nextAmount > 0) {
          fixedRupeeSevenMisread = true;
          const nextFingerprint = buildFingerprint({
            date: entry.tx.date,
            amount: nextAmount,
            type: entry.tx.type,
            merchant: entry.tx.merchant,
            utr: entry.tx.utr,
          });
          return {
            ...entry.tx,
            amount: nextAmount,
            fingerprint: nextFingerprint,
          };
        }
      }
    }
    return entry.tx;
  });

  return { source, transactions, summaryTotal, fixedRupeeSevenMisread };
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
