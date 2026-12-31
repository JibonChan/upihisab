import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings, Expense, ScanRecord } from '../types';

const KEYS = {
  expenses: '@autohisab/expenses_v1',
  scans: '@autohisab/scans_v1',
  settings: '@autohisab/settings_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  dailyBudget: 1500,
  monthlyBudget: 30000,
  currencySymbol: '₹',
  themeMode: 'system',
  ocrMode: 'on_device',
  rupeeDetectionMode: 'shape_check',
  geminiApiKey: '',
  customOcrEndpoint: '',
  autoExcludeFailed: true,
  autoExcludeDuplicates: true,
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export const expenseStore = {
  async loadExpenses(): Promise<Expense[]> {
    const list = await readJson<Expense[]>(KEYS.expenses, []);
    return list.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async saveExpenses(expenses: Expense[]): Promise<void> {
    await writeJson(KEYS.expenses, expenses);
  },

  async loadScans(): Promise<ScanRecord[]> {
    const list = await readJson<ScanRecord[]>(KEYS.scans, []);
    return list.sort((a, b) => b.scannedAt.localeCompare(a.scannedAt));
  },

  async saveScans(scans: ScanRecord[]): Promise<void> {
    await writeJson(KEYS.scans, scans.slice(0, 100));
  },

  async loadSettings(): Promise<AppSettings> {
    const saved = await readJson<Partial<AppSettings>>(KEYS.settings, {});
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...saved };
    // Migrate legacy removed modes to default shape_check
    if (
      merged.rupeeDetectionMode !== 'shape_check' &&
      merged.rupeeDetectionMode !== 'always_strip_leading_seven'
    ) {
      merged.rupeeDetectionMode = 'shape_check';
    }
    return merged;
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await writeJson(KEYS.settings, settings);
  },

  async clearAll(): Promise<void> {
    await AsyncStorage.multiRemove([KEYS.expenses, KEYS.scans]);
  },
};
