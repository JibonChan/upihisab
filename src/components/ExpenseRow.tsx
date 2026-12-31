import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCategoryMeta } from '../constants/categories';
import { useTheme } from '../context/AppContext';
import { radius, spacing, type ThemeColors } from '../theme';
import type { Expense, PaymentApp } from '../types';
import { formatCurrency } from '../utils/format';

interface ExpenseRowProps {
  expense: Expense;
  currencySymbol?: string;
  onPress?: (expense: Expense) => void;
  showDate?: boolean;
}

export function ExpenseRow({
  expense,
  currencySymbol = '₹',
  onPress,
  showDate = false,
}: ExpenseRowProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const cat = getCategoryMeta(expense.category);
  const src =
    expense.source === 'gpay'
      ? { label: 'GPay', color: colors.gpay, bg: colors.gpaySoft }
      : expense.source === 'phonepe'
        ? { label: 'PhonePe', color: colors.phonepe, bg: colors.phonepeSoft }
        : expense.source === 'manual'
          ? { label: 'Manual', color: colors.primary, bg: colors.primarySoft }
          : { label: 'UPI', color: colors.textSecondary, bg: colors.surfaceMuted };

  const isCredit = expense.type === 'credit';
  const catBg = isDark ? `${cat.color}24` : cat.bgColor;

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.72 : 1}
      onPress={() => onPress?.(expense)}
      style={styles.container}
    >
      <View style={[styles.iconWrap, { backgroundColor: catBg }]}>
        <Ionicons
          name={cat.icon as keyof typeof Ionicons.glyphMap}
          size={20}
          color={cat.color}
        />
      </View>

      <View style={styles.details}>
        <Text style={styles.merchant} numberOfLines={1}>
          {expense.merchant}
        </Text>
        <View style={styles.metaRow}>
          <View style={[styles.badge, { backgroundColor: src.bg }]}>
            <Text style={[styles.badgeText, { color: src.color }]}>{src.label}</Text>
          </View>
          <Text style={styles.metaText} numberOfLines={1}>
            {cat.label}
            {showDate ? ` • ${expense.date}` : ''}
            {expense.time ? ` • ${expense.time}` : ''}
          </Text>
        </View>
      </View>

      <View style={styles.amountCol}>
        <Text style={[styles.amount, { color: isCredit ? colors.credit : colors.text }]}>
          {isCredit ? '+' : '-'}
          {formatCurrency(expense.amount, currencySymbol)}
        </Text>
        {expense.status !== 'completed' && (
          <Text style={styles.statusTag}>{expense.status.toUpperCase()}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.sm,
    },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    details: {
      flex: 1,
      marginRight: spacing.sm,
    },
    merchant: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 4,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    badge: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.sm,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '700',
    },
    metaText: {
      fontSize: 12,
      color: colors.textSecondary,
      flexShrink: 1,
    },
    amountCol: {
      alignItems: 'flex-end',
    },
    amount: {
      fontSize: 15,
      fontWeight: '700',
    },
    statusTag: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.warning,
      marginTop: 2,
    },
  });
