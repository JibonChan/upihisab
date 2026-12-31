import { CATEGORIES } from '../constants/categories';
import type { ExpenseCategoryId, TransactionType } from '../types';
import { normalizeText } from '../utils/format';

/**
 * Classifies a UPI merchant description into an expense category.
 * Checks income/refund keywords for credits first, then scores merchant keywords.
 */
export function categorizeTransaction(
  merchant: string,
  type: TransactionType = 'debit',
  rawText = ''
): ExpenseCategoryId {
  const normalizedMerchant = normalizeText(merchant);
  const combined = `${normalizedMerchant} ${normalizeText(rawText)}`;

  if (type === 'credit') {
    const incomeKeywords = ['salary', 'cashback', 'refund', 'reward', 'dividend', 'interest', 'bonus'];
    if (incomeKeywords.some((kw) => combined.includes(kw))) {
      return 'income';
    }
    return 'income';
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

  // Heuristic: "To First Last" style person-to-person transfer
  if (bestCategory === 'other' && /^[a-z]+\s+[a-z]+(\s+[a-z]+)?$/.test(normalizedMerchant)) {
    return 'transfer';
  }

  return bestCategory;
}
