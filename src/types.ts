export type PaymentApp = 'gpay' | 'phonepe' | 'other' | 'manual';

export type TransactionType = 'debit' | 'credit';

export type TransactionStatus = 'completed' | 'failed' | 'pending' | 'refunded';

export type ExpenseCategoryId =
  | 'food'
  | 'groceries'
  | 'transport'
  | 'shopping'
  | 'bills'
  | 'entertainment'
  | 'health'
  | 'transfer'
  | 'income'
  | 'other';

export interface CategoryMeta {
  id: ExpenseCategoryId;
  label: string;
  color: string;
  bgColor: string;
  icon: string; // Ionicons glyph name
  keywords: string[];
}

export interface Expense {
  id: string;
  merchant: string;
  amount: number;
  type: TransactionType;
  category: ExpenseCategoryId;
  /** ISO date string YYYY-MM-DD */
  date: string;
  /** Optional display time like "10:42 AM" */
  time?: string;
  source: PaymentApp;
  status: TransactionStatus;
  /** Optional UPI reference / UTR number */
  utr?: string;
  notes?: string;
  /** Deterministic key used to prevent duplicate imports */
  fingerprint: string;
  scanId?: string;
  createdAt: string;
}

export interface ParsedTransaction {
  tempId: string;
  merchant: string;
  amount: number;
  type: TransactionType;
  category: ExpenseCategoryId;
  date: string;
  time?: string;
  source: PaymentApp;
  status: TransactionStatus;
  utr?: string;
  confidence: number; // 0..1
  rawText: string;
  fingerprint: string;
  isDuplicate: boolean;
  duplicateReason?: string;
  selected: boolean;
}

export interface ScanRecord {
  id: string;
  source: PaymentApp;
  imageUri?: string;
  scannedAt: string;
  totalFound: number;
  importedCount: number;
  duplicateCount: number;
  failedCount: number;
  ocrEngine: OcrMode;
}

export type OcrMode = 'on_device' | 'gemini_vision' | 'custom_api' | 'sample';

export type ThemeMode = 'system' | 'light' | 'dark';

export type RupeeDetectionMode =
  | 'devanagari'
  | 'shape_check'
  | 'both'
  | 'always_strip_leading_seven';

export interface AppSettings {
  dailyBudget: number;
  monthlyBudget: number;
  currencySymbol: string;
  themeMode: ThemeMode;
  ocrMode: OcrMode;
  rupeeDetectionMode: RupeeDetectionMode;
  geminiApiKey: string;
  customOcrEndpoint: string;
  autoExcludeFailed: boolean;
  autoExcludeDuplicates: boolean;
}

export interface OcrResult {
  rawText: string;
  detectedApp?: PaymentApp;
  engineUsed: OcrMode;
  /** Populated directly when structured AI OCR returns JSON transactions */
  structuredTransactions?: Array<{
    merchant: string;
    amount: number;
    type: TransactionType;
    date?: string;
    time?: string;
    status?: TransactionStatus;
    utr?: string;
    source?: PaymentApp;
  }>;
  warning?: string;
}
