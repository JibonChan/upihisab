import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { ExpenseModal } from '../components/ExpenseModal';
import { ExpenseRow } from '../components/ExpenseRow';
import { getCategoryMeta } from '../constants/categories';
import { useApp } from '../context/AppContext';
import { colors, radius, spacing } from '../theme';
import type { Expense, ExpenseCategoryId } from '../types';
import {
  formatCurrency,
  getCurrentMonthPrefix,
  getTodayISO,
} from '../utils/format';

type TabParamList = {
  Home: undefined;
  Scan: undefined;
  Expenses: undefined;
  Settings: undefined;
};

export function HomeScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const { expenses, settings, scans, addManualExpense, updateExpense, deleteExpense } = useApp();
  const [editing, setEditing] = useState<Expense | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const todayISO = getTodayISO();
  const monthPrefix = getCurrentMonthPrefix();

  const stats = useMemo(() => {
    let todaySpend = 0;
    let todayIncome = 0;
    let monthSpend = 0;
    let monthIncome = 0;
    const categoryTotals = new Map<ExpenseCategoryId, number>();

    for (const exp of expenses) {
      if (exp.status === 'failed' || exp.status === 'pending') continue;

      if (exp.date === todayISO) {
        if (exp.type === 'debit') todaySpend += exp.amount;
        else todayIncome += exp.amount;
      }

      if (exp.date.startsWith(monthPrefix)) {
        if (exp.type === 'debit') {
          monthSpend += exp.amount;
          categoryTotals.set(
            exp.category,
            (categoryTotals.get(exp.category) ?? 0) + exp.amount
          );
        } else {
          monthIncome += exp.amount;
        }
      }
    }

    const topCategories = Array.from(categoryTotals.entries())
      .map(([id, total]) => ({ id, total, meta: getCategoryMeta(id) }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return { todaySpend, todayIncome, monthSpend, monthIncome, topCategories };
  }, [expenses, todayISO, monthPrefix]);

  const dailyRatio =
    settings.dailyBudget > 0 ? Math.min(1, stats.todaySpend / settings.dailyBudget) : 0;
  const overDailyBudget = stats.todaySpend > settings.dailyBudget && settings.dailyBudget > 0;
  const recentExpenses = expenses.slice(0, 6);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>SnapSpend</Text>
            <Text style={styles.subtitle}>GPay & PhonePe Expense Tracker</Text>
          </View>
          <TouchableOpacity
            style={styles.addHeaderBtn}
            onPress={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Ionicons name="add" size={22} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Hero Summary Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.heroLabel}>Spent Today</Text>
              <Text style={styles.heroAmount}>
                {formatCurrency(stats.todaySpend, settings.currencySymbol)}
              </Text>
            </View>
            <View style={styles.heroBadge}>
              <Ionicons name="scan-outline" size={14} color={colors.primaryLight} />
              <Text style={styles.heroBadgeText}>{scans.length} scans</Text>
            </View>
          </View>

          <View style={styles.budgetBarWrap}>
            <View style={styles.budgetTrack}>
              <View
                style={[
                  styles.budgetFill,
                  {
                    width: `${Math.max(4, Math.round(dailyRatio * 100))}%`,
                    backgroundColor: overDailyBudget ? '#F87171' : '#2DD4BF',
                  },
                ]}
              />
            </View>
            <Text style={styles.budgetText}>
              {overDailyBudget
                ? `Over daily limit of ${formatCurrency(settings.dailyBudget, settings.currencySymbol)}`
                : `${Math.round(dailyRatio * 100)}% of ${formatCurrency(settings.dailyBudget, settings.currencySymbol)} daily limit`}
            </Text>
          </View>

          <View style={styles.heroMetrics}>
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>This Month</Text>
              <Text style={styles.metricValue}>
                {formatCurrency(stats.monthSpend, settings.currencySymbol)}
              </Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricBox}>
              <Text style={styles.metricLabel}>Received (Mo)</Text>
              <Text style={[styles.metricValue, { color: '#6EE7B7' }]}>
                +{formatCurrency(stats.monthIncome, settings.currencySymbol)}
              </Text>
            </View>
          </View>
        </View>

        {/* Primary CTA */}
        <TouchableOpacity
          style={styles.scanCta}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Scan')}
        >
          <View style={styles.scanCtaIcon}>
            <Ionicons name="camera-outline" size={24} color={colors.inverse} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.scanCtaTitle}>Upload Daily Screenshot</Text>
            <Text style={styles.scanCtaSub}>
              Check GPay or PhonePe history for new expenses & duplicates
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.inverse} />
        </TouchableOpacity>

        {/* Category Breakdown */}
        {stats.topCategories.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Top Categories This Month</Text>
            <View style={styles.card}>
              {stats.topCategories.map((item) => {
                const share =
                  stats.monthSpend > 0
                    ? Math.round((item.total / stats.monthSpend) * 100)
                    : 0;
                return (
                  <View key={item.id} style={styles.catRow}>
                    <View style={[styles.catIcon, { backgroundColor: item.meta.bgColor }]}>
                      <Ionicons
                        name={item.meta.icon as keyof typeof Ionicons.glyphMap}
                        size={16}
                        color={item.meta.color}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.catTop}>
                        <Text style={styles.catName}>{item.meta.label}</Text>
                        <Text style={styles.catAmt}>
                          {formatCurrency(item.total, settings.currencySymbol)}{' '}
                          <Text style={styles.catPct}>({share}%)</Text>
                        </Text>
                      </View>
                      <View style={styles.catTrack}>
                        <View
                          style={[
                            styles.catFill,
                            {
                              width: `${Math.max(4, share)}%`,
                              backgroundColor: item.meta.color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Recent Expenses */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            {expenses.length > 0 && (
              <TouchableOpacity onPress={() => navigation.navigate('Expenses')}>
                <Text style={styles.seeAll}>See all</Text>
              </TouchableOpacity>
            )}
          </View>

          {recentExpenses.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={36} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No expenses tracked yet</Text>
              <Text style={styles.emptySub}>
                Upload a screenshot from GPay or PhonePe, or tap "Try sample" inside the Scan tab.
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => navigation.navigate('Scan')}
              >
                <Text style={styles.emptyBtnText}>Scan First Screenshot</Text>
              </TouchableOpacity>
            </View>
          ) : (
            recentExpenses.map((exp) => (
              <ExpenseRow
                key={exp.id}
                expense={exp}
                currencySymbol={settings.currencySymbol}
                showDate
                onPress={(item) => {
                  setEditing(item);
                  setModalOpen(true);
                }}
              />
            ))
          )}
        </View>
      </ScrollView>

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

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  brand: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  addHeaderBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: colors.darkCard,
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroLabel: {
    fontSize: 13,
    color: '#94A3B8',
    fontWeight: '500',
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.inverse,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.darkCardAlt,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  heroBadgeText: {
    fontSize: 12,
    color: colors.primaryLight,
    fontWeight: '600',
  },
  budgetBarWrap: {
    marginTop: spacing.lg,
  },
  budgetTrack: {
    height: 8,
    backgroundColor: '#334155',
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  budgetFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  budgetText: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 6,
  },
  heroMetrics: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  metricBox: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    backgroundColor: '#334155',
    marginHorizontal: spacing.lg,
  },
  metricLabel: {
    fontSize: 12,
    color: '#94A3B8',
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.inverse,
    marginTop: 2,
  },
  scanCta: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  scanCtaIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCtaTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.inverse,
  },
  scanCtaSub: {
    fontSize: 12,
    color: '#CCFBF1',
    marginTop: 2,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  catIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  catAmt: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  catPct: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
  catTrack: {
    height: 6,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  catFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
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
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  emptyBtnText: {
    color: colors.primaryDark,
    fontWeight: '700',
    fontSize: 13,
  },
});
