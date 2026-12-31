import type { Expense, ParsedTransaction, TransactionType } from '../types';
import { normalizeText } from '../utils/format';

export interface FingerprintInput {
  date: string;
  amount: number;
  type: TransactionType;
  merchant: string;
  utr?: string;
}

/**
 * Generates a deterministic fingerprint for deduplication across overlapping screenshots.
 * If a UTR / UPI reference number is available, it uniquely identifies the transaction.
 */
export function buildFingerprint(input: FingerprintInput): string {
  const cleanUtr = input.utr?.replace(/\D/g, '');
  if (cleanUtr && cleanUtr.length >= 10) {
    return `utr:${cleanUtr}`;
  }
  const roundedAmount = Number(input.amount).toFixed(2);
  const cleanMerchant = normalizeText(input.merchant).slice(0, 32).replace(/\s+/g, '_');
  return `${input.date}|${input.type}|${roundedAmount}|${cleanMerchant}`;
}

/**
 * Flags duplicate transactions against existing saved expenses AND within the same batch.
 */
export function markDuplicates(
  candidates: ParsedTransaction[],
  existingExpenses: Expense[],
  autoExcludeDuplicates = true
): ParsedTransaction[] {
  const existingByFp = new Map<string, Expense>();
  const existingByUtr = new Map<string, Expense>();

  for (const exp of existingExpenses) {
    existingByFp.set(exp.fingerprint, exp);
    if (exp.utr) {
      existingByUtr.set(exp.utr.replace(/\D/g, ''), exp);
    }
  }

  const seenInBatch = new Set<string>();

  return candidates.map((tx) => {
    const cleanUtr = tx.utr?.replace(/\D/g, '');
    const fp = buildFingerprint({
      date: tx.date,
      amount: tx.amount,
      type: tx.type,
      merchant: tx.merchant,
      utr: cleanUtr,
    });

    let isDuplicate = false;
    let duplicateReason: string | undefined;

    if (cleanUtr && existingByUtr.has(cleanUtr)) {
      isDuplicate = true;
      duplicateReason = `Matches existing UTR ${cleanUtr}`;
    } else if (existingByFp.has(fp)) {
      isDuplicate = true;
      duplicateReason = 'Already saved in your expenses';
    } else if (seenInBatch.has(fp)) {
      isDuplicate = true;
      duplicateReason = 'Duplicate inside uploaded screenshots';
    } else {
      // Soft match: same date, amount, and type with overlapping merchant tokens
      const txTokens = new Set(normalizeText(tx.merchant).split(' ').filter((w) => w.length >= 3));
      const softMatch = existingExpenses.find((exp) => {
        if (exp.date !== tx.date || exp.type !== tx.type) return false;
        if (Math.abs(exp.amount - tx.amount) > 0.01) return false;
        if (tx.time && exp.time && tx.time.toLowerCase() === exp.time.toLowerCase()) return true;
        const expTokens = normalizeText(exp.merchant).split(' ').filter((w) => w.length >= 3);
        const overlap = expTokens.filter((w) => txTokens.has(w)).length;
        return overlap >= 1;
      });
      if (softMatch) {
        isDuplicate = true;
        duplicateReason = `Similar to "${softMatch.merchant}" (${softMatch.date})`;
      }
    }

    seenInBatch.add(fp);

    return {
      ...tx,
      fingerprint: fp,
      isDuplicate,
      duplicateReason,
      selected: isDuplicate && autoExcludeDuplicates ? false : tx.selected,
    };
  });
}
