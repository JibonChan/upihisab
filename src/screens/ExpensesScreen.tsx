import React, { useMemo, useState } from 'react';
import {
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ExpenseModal } from '../components/ExpenseModal';
import { ExpenseRow } from '../components/ExpenseRow';
import { ScreenFadeIn } from '../components/ScreenFadeIn';
import { useApp, useTheme } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { exportExpensesToCsv } from '../services/exportService';
import { radius, spacing, type ThemeColors } from '../theme';
import type { Expense, PaymentApp, TransactionType } from '../types';
import { formatCurrency, formatDateHeading } from '../utils/format';

type TypeFilter = 'all' | TransactionType;
type SourceFilter = 'all' | PaymentApp;

interface DaySection {
  title: string;
  date: string;
  daySpend: number;
  data: Expense[];
}

export function ExpensesScreen() {
  const { expenses, settings, addManualExpense, updateExpense, deleteExpense } = useApp();
  const { colors } = useTheme();
  const { showDialog, showToast } = useFeedback();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [editing, setEditing] = useState<Expense | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const sections = useMemo<DaySection[]>(() => {
    const q = query.trim().toLowerCase();
    const filtered = expenses.filter((exp) => {
      if (typeFilter !== 'all' && exp.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && exp.source !== sourceFilter) return false;
      if (q) {
        const hay = `${exp.merchant} ${exp.category} ${exp.source} ${exp.utr ?? ''} ${exp.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const map = new Map<string, Expense[]>();
    for (const exp of filtered) {
      const list = map.get(exp.date) ?? [];
      list.push(exp);
      map.set(exp.date, list);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, data]) => {
        const daySpend = data
          .filter((d) => d.type === 'debit' && d.status !== 'failed' && d.status !== 'pending')
          .reduce((s, d) => s + d.amount, 0);
        return {
          date,
          title: formatDateHeading(date),
          daySpend,
          data,
        };
      });
  }, [expenses, query, typeFilter, sourceFilter]);

  const handleExport = async () => {
    if (expenses.length === 0) {
      showDialog({
        title: 'No data to export',
        message: 'Add or scan at least one expense before exporting.',
        variant: 'info',
      });
      return;
    }
    try {
      await exportExpensesToCsv(expenses);
      showToast('CSV export ready', 'success');
    } catch (err) {
      showDialog({
        title: 'Export failed',
        message: err instanceof Error ? err.message : 'Unable to export CSV.',
        variant: 'danger',
      });
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenFadeIn>
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Ionicons name="wallet-outline" size={24} color={colors.primary} />
            <Text style={styles.title}>Expenses</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={handleExport}>
              <Ionicons name="download-outline" size={20} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Ionicons name="add" size={20} color={colors.inverse} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search merchant, UTR, category..."
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter chips */}
        <View style={styles.filterRow}>
          {(['all', 'debit', 'credit'] as TypeFilter[]).map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.chip, typeFilter === t && styles.chipActive]}
              onPress={() => setTypeFilter(t)}
            >
              <Text style={[styles.chipText, typeFilter === t && styles.chipTextActive]}>
                {t === 'all' ? 'All' : t === 'debit' ? 'Paid' : 'Received'}
              </Text>
            </TouchableOpacity>
          ))}
          <View style={styles.chipDivider} />
          {(['all', 'gpay', 'phonepe'] as SourceFilter[]).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.chip, sourceFilter === s && styles.chipActive]}
              onPress={() => setSourceFilter(s)}
            >
              <Text style={[styles.chipText, sourceFilter === s && styles.chipTextActive]}>
                {s === 'all' ? 'Any App' : s === 'gpay' ? 'GPay' : 'PhonePe'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionDate}>{section.title}</Text>
              <Text style={styles.sectionTotal}>
                Spent {formatCurrency(section.daySpend, settings.currencySymbol)}
              </Text>
            </View>
          )}
          renderItem={({ item }) => (
            <ExpenseRow
              expense={item}
              currencySymbol={settings.currencySymbol}
              onPress={(exp) => {
                setEditing(exp);
                setModalOpen(true);
              }}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Ionicons name="folder-open-outline" size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No matching transactions</Text>
              <Text style={styles.emptySub}>
                Try clearing your filters or upload a screenshot from the Scan tab.
              </Text>
            </View>
          }
        />
      </ScreenFadeIn>

      <ExpenseModal
        visible={modalOpen}
        initial={editing}
        currencySymbol={settings.currencySymbol}
        onClose={() => setModalOpen(false)}
        onSave={async (data) => {
          if (editing) {
            await updateExpense(editing.id, data);
          } else {
            await addManualExpense(data);
          }
        }}
        onDelete={deleteExpense}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
    },
    headerActions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    iconBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtn: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    searchWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      marginHorizontal: spacing.lg,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
    },
    searchInput: {
      flex: 1,
      paddingVertical: spacing.sm + 2,
      fontSize: 14,
      color: colors.text,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    chipTextActive: {
      color: colors.inverse,
    },
    chipDivider: {
      width: 1,
      height: 18,
      backgroundColor: colors.borderStrong,
      marginHorizontal: 2,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxxl,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    sectionDate: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    sectionTotal: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    emptyWrap: {
      alignItems: 'center',
      paddingVertical: spacing.xxxl * 1.5,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginTop: spacing.md,
    },
    emptySub: {
      fontSize: 13,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      paddingHorizontal: spacing.xl,
    },
  });
