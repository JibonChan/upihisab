import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { exportExpensesToCsv, exportExpensesToJson } from '../services/exportService';
import { colors, radius, spacing } from '../theme';
import type { OcrMode } from '../types';

const OCR_OPTIONS: Array<{ id: OcrMode; title: string; subtitle: string }> = [
  {
    id: 'on_device',
    title: 'On-Device OCR (ML Kit)',
    subtitle: 'Private & offline in EAS Dev/Store builds. Zero server cost.',
  },
  {
    id: 'gemini_vision',
    title: 'Gemini Vision AI (BYO Key)',
    subtitle: 'Highest accuracy for tricky screenshots using your API key.',
  },
  {
    id: 'custom_api',
    title: 'Custom Backend OCR Proxy',
    subtitle: 'Recommended for Play Store & App Store production apps.',
  },
];

export function SettingsScreen() {
  const { expenses, scans, settings, updateSettings, clearAllData } = useApp();

  const [dailyBudgetInput, setDailyBudgetInput] = useState(String(settings.dailyBudget));
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState(String(settings.monthlyBudget));
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);
  const [customUrl, setCustomUrl] = useState(settings.customOcrEndpoint);

  const saveBudgets = () => {
    const daily = parseFloat(dailyBudgetInput) || 0;
    const monthly = parseFloat(monthlyBudgetInput) || 0;
    void updateSettings({ dailyBudget: daily, monthlyBudget: monthly });
    Alert.alert('Saved', 'Your budget targets have been updated.');
  };

  const saveOcrConfig = () => {
    void updateSettings({
      geminiApiKey: geminiKey.trim(),
      customOcrEndpoint: customUrl.trim(),
    });
    Alert.alert('Saved', 'OCR configuration updated.');
  };

  const handleClear = () => {
    Alert.alert(
      'Clear all expenses?',
      'This removes all saved expenses and scan history from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: () => {
            void clearAllData();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Settings</Text>

        {/* Stats Card */}
        <View style={styles.statsCard}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{expenses.length}</Text>
            <Text style={styles.statLabel}>Transactions</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{scans.length}</Text>
            <Text style={styles.statLabel}>Screenshots Scanned</Text>
          </View>
        </View>

        {/* Budgets */}
        <Text style={styles.sectionTitle}>Budget Limits</Text>
        <View style={styles.card}>
          <View style={styles.inputRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Daily limit ({settings.currencySymbol})</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={dailyBudgetInput}
                onChangeText={setDailyBudgetInput}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Monthly limit ({settings.currencySymbol})</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={monthlyBudgetInput}
                onChangeText={setMonthlyBudgetInput}
              />
            </View>
          </View>
          <TouchableOpacity style={styles.saveBtn} onPress={saveBudgets}>
            <Text style={styles.saveBtnText}>Save Budget Targets</Text>
          </TouchableOpacity>
        </View>

        {/* Screenshot Checking Rules */}
        <Text style={styles.sectionTitle}>Screenshot Checking Rules</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: spacing.md }}>
              <Text style={styles.switchTitle}>Auto-skip duplicate payments</Text>
              <Text style={styles.switchSub}>
                Unchecks payments already saved from overlapping screenshots
              </Text>
            </View>
            <Switch
              value={settings.autoExcludeDuplicates}
              onValueChange={(val) => void updateSettings({ autoExcludeDuplicates: val })}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.switchRow}>
            <View style={{ flex: 1, marginRight: spacing.md }}>
              <Text style={styles.switchTitle}>Auto-skip failed & pending</Text>
              <Text style={styles.switchSub}>
                Prevents unsuccessful UPI attempts from inflating your spend
              </Text>
            </View>
            <Switch
              value={settings.autoExcludeFailed}
              onValueChange={(val) => void updateSettings({ autoExcludeFailed: val })}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
            />
          </View>
        </View>

        {/* OCR Engine */}
        <Text style={styles.sectionTitle}>OCR Engine</Text>
        <View style={styles.card}>
          {OCR_OPTIONS.map((opt, idx) => {
            const active = settings.ocrMode === opt.id;
            return (
              <React.Fragment key={opt.id}>
                {idx > 0 && <View style={styles.rowDivider} />}
                <TouchableOpacity
                  style={styles.ocrRow}
                  onPress={() => void updateSettings({ ocrMode: opt.id })}
                >
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.switchTitle}>{opt.title}</Text>
                    <Text style={styles.switchSub}>{opt.subtitle}</Text>
                  </View>
                </TouchableOpacity>
              </React.Fragment>
            );
          })}

          {settings.ocrMode === 'gemini_vision' && (
            <View style={{ marginTop: spacing.md }}>
              <Text style={styles.label}>Gemini API Key (stored locally on device)</Text>
              <TextInput
                style={styles.input}
                placeholder="AIza..."
                secureTextEntry
                autoCapitalize="none"
                value={geminiKey}
                onChangeText={setGeminiKey}
              />
              <TouchableOpacity style={styles.saveBtn} onPress={saveOcrConfig}>
                <Text style={styles.saveBtnText}>Save API Key</Text>
              </TouchableOpacity>
            </View>
          )}

          {settings.ocrMode === 'custom_api' && (
            <View style={{ marginTop: spacing.md }}>
              <Text style={styles.label}>HTTPS OCR Endpoint URL</Text>
              <TextInput
                style={styles.input}
                placeholder="https://your-api.com/api/parse-upi"
                autoCapitalize="none"
                value={customUrl}
                onChangeText={setCustomUrl}
              />
              <TouchableOpacity style={styles.saveBtn} onPress={saveOcrConfig}>
                <Text style={styles.saveBtnText}>Save Endpoint URL</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Export & Reset */}
        <Text style={styles.sectionTitle}>Data & Backup</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              void exportExpensesToCsv(expenses).catch((e) =>
                Alert.alert('Export failed', e instanceof Error ? e.message : 'Error')
              );
            }}
          >
            <Ionicons name="document-text-outline" size={20} color={colors.primary} />
            <Text style={styles.actionText}>Export Expenses as CSV</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.rowDivider} />
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              void exportExpensesToJson(expenses).catch((e) =>
                Alert.alert('Backup failed', e instanceof Error ? e.message : 'Error')
              );
            }}
          >
            <Ionicons name="cloud-download-outline" size={20} color={colors.info} />
            <Text style={styles.actionText}>Backup Full Data (JSON)</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.rowDivider} />
          <TouchableOpacity style={styles.actionRow} onPress={handleClear}>
            <Ionicons name="trash-outline" size={20} color={colors.debit} />
            <Text style={[styles.actionText, { color: colors.debit }]}>
              Clear All Local Data
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.version}>SnapSpend v1.0.0 • Built with React Native & Expo</Text>
      </ScrollView>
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
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.lg,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: colors.darkCard,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    backgroundColor: '#334155',
  },
  statNum: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.inverse,
  },
  statLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  inputRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 5,
  },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 1,
    fontSize: 14,
    color: colors.text,
  },
  saveBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 4,
    alignItems: 'center',
  },
  saveBtnText: {
    color: colors.inverse,
    fontSize: 14,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  ocrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  switchSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  actionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  version: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
});
