import { CATEGORIES } from '../constants/categories';
import type { ExpenseCategoryId, TransactionType } from '../types';
import { normalizeText } from '../utils/format';

// Matches Indian vehicle registration plates like AS01UC0620, KA01AB1234, MH12DE1433
const VEHICLE_PLATE_REGEX = /^[A-Z]{2}\s?\d{2}\s?[A-Z]{1,2}\s?\d{4}$/i;

/**
 * Classifies a UPI merchant description into an expense category.
 * Checks income/refund keywords for credits first, then scores merchant keywords.
 */
export function categorizeTransaction(
  merchant: string,
  type: TransactionType = 'debit',
  rawText = ''
): ExpenseCategoryId {
  const trimmed = merchant.trim();
  const normalizedMerchant = normalizeText(trimmed);
  const combined = `${normalizedMerchant} ${normalizeText(rawText)}`;

  if (type === 'credit') {
    const incomeKeywords = ['salary', 'cashback', 'refund', 'reward', 'dividend', 'interest', 'bonus'];
    if (incomeKeywords.some((kw) => combined.includes(kw))) {
      return 'income';
    }
    return 'income';
  }

  // Indian vehicle plate merchant names are almost always auto/cab/parking/transport
  if (VEHICLE_PLATE_REGEX.test(trimmed)) {
    return 'transport';
  }

  let bestCategory: ExpenseCategoryId = 'other';
  let bestScore = 0;

  for (const cat of CATEGORIES) {
    if (cat.id === 'other' || cat.id === 'income') continue;
    let score = 0;
    for (const kw of cat.keywords) {
      const normalizedKw = kw.trim().toLowerCase();
      if (!normalizedKw) continue;
      if (normalizedMerchant.includes(normalizedKw)) {
        // Stronger weight when matched directly on the merchant name
        score += 3 + normalizedKw.length / 20;
      } else if (combined.includes(normalizedKw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat.id;
    }
  }

  // Heuristic: "First Last", "Mr Jamal Sheikh", or 3-word person names -> transfer
  const nameWithoutTitle = normalizedMerchant.replace(/^(mr|mrs|ms|dr|shri|smt)\s+/, '');
  if (
    bestCategory === 'other' &&
    /^[a-z]+\s+[a-z]+(\s+[a-z]+)?$/.test(nameWithoutTitle)
  ) {
    return 'transfer';
  }

  return bestCategory;
}
