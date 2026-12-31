import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { buildFingerprint } from '../services/deduplicator';
import { DEFAULT_SETTINGS, expenseStore } from '../storage/expenseStore';
import { DARK_COLORS, LIGHT_COLORS, type ThemeColors } from '../theme';
import type {
  AppSettings,
  Expense,
  ExpenseCategoryId,
  ParsedTransaction,
  PaymentApp,
  ScanRecord,
  ThemeMode,
  TransactionStatus,
  TransactionType,
} from '../types';
import { generateId } from '../utils/format';

export interface ManualExpenseInput {
  merchant: string;
  amount: number;
  type: TransactionType;
  category: ExpenseCategoryId;
  date: string;
  time?: string;
  source?: PaymentApp;
  status?: TransactionStatus;
  utr?: string;
  notes?: string;
}

interface AppContextValue {
  expenses: Expense[];
  scans: ScanRecord[];
  settings: AppSettings;
  isLoading: boolean;
  isDark: boolean;
  colors: ThemeColors;
  addManualExpense: (input: ManualExpenseInput) => Promise<void>;
  updateExpense: (id: string, patch: Partial<Omit<Expense, 'id' | 'createdAt'>>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  importParsedTransactions: (
    items: ParsedTransaction[],
    scanMeta: Omit<ScanRecord, 'id' | 'scannedAt' | 'importedCount'>
  ) => Promise<number>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function sortExpenses(list: Expense[]): Expense[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const [loadedExpenses, loadedScans, loadedSettings] = await Promise.all([
        expenseStore.loadExpenses(),
        expenseStore.loadScans(),
        expenseStore.loadSettings(),
      ]);
      if (!active) return;
      setExpenses(loadedExpenses);
      setScans(loadedScans);
      setSettings(loadedSettings);
      setIsLoading(false);
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' && systemScheme === 'dark');

  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  const addManualExpense = useCallback(async (input: ManualExpenseInput) => {
    const next: Expense = {
      id: generateId('exp'),
      merchant: input.merchant.trim(),
      amount: input.amount,
      type: input.type,
      category: input.category,
      date: input.date,
      time: input.time,
      source: input.source ?? 'manual',
      status: input.status ?? 'completed',
      utr: input.utr,
      notes: input.notes,
      fingerprint: buildFingerprint({
        date: input.date,
        amount: input.amount,
        type: input.type,
        merchant: input.merchant,
        utr: input.utr,
      }),
      createdAt: new Date().toISOString(),
    };
    setExpenses((prev) => {
      const updated = sortExpenses([next, ...prev]);
      void expenseStore.saveExpenses(updated);
      return updated;
    });
  }, []);

  const updateExpense = useCallback(
    async (id: string, patch: Partial<Omit<Expense, 'id' | 'createdAt'>>) => {
      setExpenses((prev) => {
        const updated = sortExpenses(
          prev.map((item) => {
            if (item.id !== id) return item;
            const merged = { ...item, ...patch };
            merged.fingerprint = buildFingerprint({
              date: merged.date,
              amount: merged.amount,
              type: merged.type,
              merchant: merged.merchant,
              utr: merged.utr,
            });
            return merged;
          })
        );
        void expenseStore.saveExpenses(updated);
        return updated;
      });
    },
    []
  );

  const deleteExpense = useCallback(async (id: string) => {
    setExpenses((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      void expenseStore.saveExpenses(updated);
      return updated;
    });
  }, []);

  const importParsedTransactions = useCallback(
    async (
      items: ParsedTransaction[],
      scanMeta: Omit<ScanRecord, 'id' | 'scannedAt' | 'importedCount'>
    ): Promise<number> => {
      const selected = items.filter((item) => item.selected && item.amount > 0);
      const scanId = generateId('scan');
      const nowIso = new Date().toISOString();

      const newExpenses: Expense[] = selected.map((tx) => ({
        id: generateId('exp'),
        merchant: tx.merchant.trim() || 'UPI Payment',
        amount: tx.amount,
        type: tx.type,
        category: tx.category,
        date: tx.date,
        time: tx.time,
        source: tx.source,
        status: tx.status,
        utr: tx.utr,
        fingerprint: buildFingerprint({
          date: tx.date,
          amount: tx.amount,
          type: tx.type,
          merchant: tx.merchant,
          utr: tx.utr,
        }),
        scanId,
        createdAt: nowIso,
      }));

      const record: ScanRecord = {
        ...scanMeta,
        id: scanId,
        scannedAt: nowIso,
        importedCount: newExpenses.length,
      };

      setExpenses((prev) => {
        const updated = sortExpenses([...newExpenses, ...prev]);
        void expenseStore.saveExpenses(updated);
        return updated;
      });

      setScans((prev) => {
        const updated = [record, ...prev];
        void expenseStore.saveScans(updated);
        return updated;
      });

      return newExpenses.length;
    },
    []
  );

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const updated = { ...prev, ...patch };
      void expenseStore.saveSettings(updated);
      return updated;
    });
  }, []);

  const clearAllData = useCallback(async () => {
    await expenseStore.clearAll();
    setExpenses([]);
    setScans([]);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      expenses,
      scans,
      settings,
      isLoading,
      isDark,
      colors,
      addManualExpense,
      updateExpense,
      deleteExpense,
      importParsedTransactions,
      updateSettings,
      clearAllData,
    }),
    [
      expenses,
      scans,
      settings,
      isLoading,
      isDark,
      colors,
      addManualExpense,
      updateExpense,
      deleteExpense,
      importParsedTransactions,
      updateSettings,
      clearAllData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function useTheme(): { colors: ThemeColors; isDark: boolean; themeMode: ThemeMode } {
  const { colors, isDark, settings } = useApp();
  return { colors, isDark, themeMode: settings.themeMode };
}
