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
 * Flags duplicate transactions against existing saved expenses (count-aware!)
 * and detects repeated identical rows inside the same screenshot batch.
 *
 * Why count-aware? In GPay list views (without timestamps/UTRs), users legitimately
 * pay the same small merchant multiple times in a day (e.g. tea/pan shop ₹13 × 3).
 * If 1 copy is already saved in DB and the screenshot has 3 copies, only 1 is flagged
 * as "already saved" while the remaining 2 stay available for import.
 */
export function markDuplicates(
  candidates: ParsedTransaction[],
  existingExpenses: Expense[],
  autoExcludeDuplicates = true
): ParsedTransaction[] {
  const existingUtrSet = new Set<string>();
  const existingCountsByFp = new Map<string, number>();

  for (const exp of existingExpenses) {
    if (exp.utr) {
      existingUtrSet.add(exp.utr.replace(/\D/g, ''));
    }
    existingCountsByFp.set(exp.fingerprint, (existingCountsByFp.get(exp.fingerprint) ?? 0) + 1);
  }

  const matchedExistingCounts = new Map<string, number>();
  const seenInBatchCounts = new Map<string, number>();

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
    let shouldAutoUncheck = false;

    const batchOccurrence = (seenInBatchCounts.get(fp) ?? 0) + 1;
    seenInBatchCounts.set(fp, batchOccurrence);

    if (cleanUtr && existingUtrSet.has(cleanUtr)) {
      isDuplicate = true;
      duplicateReason = `Matches existing UTR ${cleanUtr}`;
      shouldAutoUncheck = true;
    } else if (existingCountsByFp.has(fp)) {
      const existingTotal = existingCountsByFp.get(fp) ?? 0;
      const alreadyMatched = matchedExistingCounts.get(fp) ?? 0;
      if (alreadyMatched < existingTotal) {
        matchedExistingCounts.set(fp, alreadyMatched + 1);
        isDuplicate = true;
        duplicateReason =
          existingTotal > 1
            ? `Already saved (${alreadyMatched + 1}/${existingTotal} matched)`
            : 'Already saved in your expenses';
        shouldAutoUncheck = true;
      }
    } else if (!cleanUtr && batchOccurrence > 1) {
      // Same merchant + amount + date repeated inside the same screenshot batch.
      // Keep it flagged for review (could be genuine repeat OR scrolling-screenshot stitch overlap).
      isDuplicate = true;
      duplicateReason = `Repeat #${batchOccurrence} on same day — verify if genuine`;
      shouldAutoUncheck = false;
    } else if (!cleanUtr) {
      // Soft match: same date, amount, type, and exact time
      const softMatch = existingExpenses.find((exp) => {
        if (exp.date !== tx.date || exp.type !== tx.type) return false;
        if (Math.abs(exp.amount - tx.amount) > 0.01) return false;
        return Boolean(tx.time && exp.time && tx.time.toLowerCase() === exp.time.toLowerCase());
      });
      if (softMatch) {
        isDuplicate = true;
        duplicateReason = `Similar to "${softMatch.merchant}" at ${softMatch.time}`;
        shouldAutoUncheck = true;
      }
    }

    return {
      ...tx,
      fingerprint: fp,
      isDuplicate,
      duplicateReason,
      selected: shouldAutoUncheck && autoExcludeDuplicates ? false : tx.selected,
    };
  });
}
