import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORIES } from '../constants/categories';
import { useTheme } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { radius, spacing, type ThemeColors } from '../theme';
import type { Expense, ExpenseCategoryId, PaymentApp, TransactionType } from '../types';
import { getTodayISO } from '../utils/format';

interface ExpenseModalProps {
  visible: boolean;
  initial?: Expense | null;
  currencySymbol: string;
  onClose: () => void;
  onSave: (data: {
    merchant: string;
    amount: number;
    type: TransactionType;
    category: ExpenseCategoryId;
    date: string;
    time?: string;
    source: PaymentApp;
    notes?: string;
  }) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
}

export function ExpenseModal({
  visible,
  initial,
  currencySymbol,
  onClose,
  onSave,
  onDelete,
}: ExpenseModalProps) {
  const { colors, isDark } = useTheme();
  const { showDialog, showToast } = useFeedback();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<TransactionType>('debit');
  const [category, setCategory] = useState<ExpenseCategoryId>('food');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState('');
  const [source, setSource] = useState<PaymentApp>('manual');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (visible) {
      setMerchant(initial?.merchant ?? '');
      setAmount(initial ? String(initial.amount) : '');
      setType(initial?.type ?? 'debit');
      setCategory(initial?.category ?? 'food');
      setDate(initial?.date ?? getTodayISO());
      setTime(initial?.time ?? '');
      setSource(initial?.source ?? 'manual');
      setNotes(initial?.notes ?? '');
    }
  }, [visible, initial]);

  const handleSave = () => {
    const parsedAmount = parseFloat(amount.replace(/,/g, ''));
    if (!merchant.trim()) {
      showDialog({
        title: 'Missing merchant',
        message: 'Please enter who you paid or received money from.',
        variant: 'warning',
      });
      return;
    }
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showDialog({
        title: 'Invalid amount',
        message: 'Please enter an amount greater than 0.',
        variant: 'warning',
      });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      showDialog({
        title: 'Invalid date',
        message: 'Use YYYY-MM-DD format (e.g. 2026-12-30).',
        variant: 'warning',
      });
      return;
    }
    void onSave({
      merchant: merchant.trim(),
      amount: parsedAmount,
      type,
      category,
      date: date.trim(),
      time: time.trim() || undefined,
      source,
      notes: notes.trim() || undefined,
    });
    showToast(initial ? 'Transaction updated' : 'Expense added', 'success');
    onClose();
  };

  const confirmDelete = () => {
    if (!initial || !onDelete) return;
    showDialog({
      title: 'Delete expense?',
      message: `Remove "${initial.merchant}" from your records?`,
      variant: 'danger',
      actions: [
        { label: 'Cancel', style: 'cancel' },
        {
          label: 'Delete',
          style: 'destructive',
          onPress: () => {
            void onDelete(initial.id);
            showToast('Expense deleted', 'warning');
            onClose();
          },
        },
      ],
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{initial ? 'Edit Transaction' : 'Add Expense'}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.segmentRow}>
              <TouchableOpacity
                style={[styles.segmentBtn, type === 'debit' && styles.segmentDebitActive]}
                onPress={() => setType('debit')}
              >
                <Text style={[styles.segmentText, type === 'debit' && styles.segmentTextActive]}>
                  Paid (Debit)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segmentBtn, type === 'credit' && styles.segmentCreditActive]}
                onPress={() => setType('credit')}
              >
                <Text style={[styles.segmentText, type === 'credit' && styles.segmentTextActive]}>
                  Received (Credit)
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Merchant / Person</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Swiggy, Zomato, Rahul"
              placeholderTextColor={colors.textMuted}
              value={merchant}
              onChangeText={setMerchant}
            />

            <View style={styles.row}>
              <View style={styles.flex1}>
                <Text style={styles.label}>Amount ({currencySymbol})</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  value={amount}
                  onChangeText={setAmount}
                />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="2026-12-30"
                  placeholderTextColor={colors.textMuted}
                  value={date}
                  onChangeText={setDate}
                />
              </View>
            </View>

            <Text style={styles.label}>Payment App</Text>
            <View style={styles.chipWrap}>
              {(['gpay', 'phonepe', 'other', 'manual'] as PaymentApp[]).map((app) => (
                <TouchableOpacity
                  key={app}
                  style={[styles.chip, source === app && styles.chipSelected]}
                  onPress={() => setSource(app)}
                >
                  <Text style={[styles.chipText, source === app && styles.chipTextSelected]}>
                    {app === 'gpay'
                      ? 'GPay'
                      : app === 'phonepe'
                        ? 'PhonePe'
                        : app === 'manual'
                          ? 'Manual'
                          : 'Other UPI'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Category</Text>
            <View style={styles.chipWrap}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.chip,
                    category === cat.id && {
                      backgroundColor: isDark ? `${cat.color}26` : cat.bgColor,
                      borderColor: cat.color,
                    },
                  ]}
                  onPress={() => setCategory(cat.id)}
                >
                  <Ionicons
                    name={cat.icon as keyof typeof Ionicons.glyphMap}
                    size={14}
                    color={category === cat.id ? cat.color : colors.textSecondary}
                    style={{ marginRight: 4 }}
                  />
                  <Text
                    style={[
                      styles.chipText,
                      category === cat.id && { color: cat.color, fontWeight: '700' },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Notes (optional)</Text>
            <TextInput
              style={[styles.input, { height: 72, textAlignVertical: 'top' }]}
              placeholder="Lunch with team, bill split, etc."
              placeholderTextColor={colors.textMuted}
              multiline
              value={notes}
              onChangeText={setNotes}
            />

            <View style={styles.actions}>
              {initial && onDelete && (
                <TouchableOpacity style={styles.deleteBtn} onPress={confirmDelete}>
                  <Ionicons name="trash-outline" size={20} color={colors.debit} />
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveBtnText}>
                  {initial ? 'Save Changes' : 'Add Expense'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.backdrop,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      padding: spacing.xl,
      maxHeight: '90%',
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.lg,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    closeBtn: {
      padding: 4,
    },
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 4,
      marginBottom: spacing.lg,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      alignItems: 'center',
    },
    segmentDebitActive: {
      backgroundColor: colors.debit,
    },
    segmentCreditActive: {
      backgroundColor: colors.credit,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.inverse,
    },
    label: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
      marginTop: spacing.sm,
    },
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      fontSize: 15,
      color: colors.text,
    },
    row: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    flex1: {
      flex: 1,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 3,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    chipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    chipText: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    chipTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.xl,
      marginBottom: spacing.md,
    },
    deleteBtn: {
      width: 48,
      height: 48,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.debit,
      backgroundColor: colors.debitSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtn: {
      flex: 1,
      backgroundColor: colors.primary,
      height: 48,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      color: colors.inverse,
      fontSize: 15,
      fontWeight: '700',
    },
  });
