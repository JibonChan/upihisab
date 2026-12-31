import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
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
import * as Haptics from 'expo-haptics';
import appConfig from '../../app.json';
import { ScreenFadeIn } from '../components/ScreenFadeIn';
import { useApp, useTheme } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { exportExpensesToCsv, exportExpensesToJson } from '../services/exportService';
import { radius, spacing, type ThemeColors } from '../theme';
import type { OcrMode, RupeeDetectionMode, ThemeMode } from '../types';

const OCR_OPTIONS: Array<{
  id: OcrMode;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    id: 'on_device',
    title: 'On-Device OCR (ML Kit)',
    subtitle: 'Offline & private. Bundled inside the APK with zero server cost.',
    icon: 'phone-portrait-outline',
  },
  {
    id: 'gemini_vision',
    title: 'Gemini Vision AI (BYO Key)',
    subtitle: 'Highest accuracy for tricky screenshots using your API key.',
    icon: 'sparkles-outline',
  },
  {
    id: 'custom_api',
    title: 'Custom Backend OCR Proxy',
    subtitle: 'Recommended for Play Store & App Store production apps.',
    icon: 'cloud-outline',
  },
];

const RUPEE_OPTIONS: Array<{
  id: RupeeDetectionMode;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  {
    id: 'devanagari',
    title: 'Devanagari Model (Default)',
    subtitle: 'Uses the offline Devanagari ML Kit model to read ₹, English letters, and numbers natively. Best all-around accuracy.',
    icon: 'language-outline',
  },
  {
    id: 'shape_check',
    title: 'First-Char Shape Check',
    subtitle: "Uses Latin OCR, then crops the first character of any amount starting with 7 to check for ₹'s double horizontal bar before converting it.",
    icon: 'scan-outline',
  },
  {
    id: 'both',
    title: 'Both (Devanagari + Shape Check)',
    subtitle: 'Checks amounts with the Devanagari model first and verifies ambiguous 7-prefixed rows with the pixel shape check. Highest accuracy, slightly slower per screenshot.',
    icon: 'layers-outline',
  },
  {
    id: 'always_strip_leading_seven',
    title: 'Assume First Char is ₹',
    subtitle: 'Treats a leading 7 on every right-side amount as ₹ and strips it directly (use if your screenshots always start amounts with ₹).',
    icon: 'cut-outline',
  },
];

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { id: 'light', label: 'Light', icon: 'sunny-outline' },
  { id: 'dark', label: 'Dark', icon: 'moon-outline' },
];

const CURRENCY_OPTIONS = ['₹', '$', '€', '£'];

export function SettingsScreen() {
  const { expenses, scans, settings, updateSettings, clearAllData } = useApp();
  const { colors, isDark } = useTheme();
  const { showDialog, showToast } = useFeedback();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [dailyBudgetInput, setDailyBudgetInput] = useState(String(settings.dailyBudget));
  const [monthlyBudgetInput, setMonthlyBudgetInput] = useState(String(settings.monthlyBudget));
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey);
  const [customUrl, setCustomUrl] = useState(settings.customOcrEndpoint);

  // Sync local form fields whenever persisted settings finish loading or update
  useEffect(() => {
    setDailyBudgetInput(String(settings.dailyBudget));
    setMonthlyBudgetInput(String(settings.monthlyBudget));
    setGeminiKey(settings.geminiApiKey);
    setCustomUrl(settings.customOcrEndpoint);
  }, [
    settings.dailyBudget,
    settings.monthlyBudget,
    settings.geminiApiKey,
    settings.customOcrEndpoint,
  ]);

  const appVersion = appConfig.expo.version;
  const buildCode = appConfig.expo.android.versionCode;

  const saveBudgets = () => {
    Keyboard.dismiss();
    const daily = parseFloat(dailyBudgetInput.replace(/,/g, ''));
    const monthly = parseFloat(monthlyBudgetInput.replace(/,/g, ''));
    if (isNaN(daily) || daily < 0 || isNaN(monthly) || monthly < 0) {
      showDialog({
        title: 'Invalid budget',
        message: 'Please enter valid non-negative numbers for your budgets.',
        variant: 'warning',
      });
      return;
    }
    void updateSettings({ dailyBudget: daily, monthlyBudget: monthly });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast('Budget targets saved', 'success');
  };

  const saveOcrConfig = () => {
    Keyboard.dismiss();
    if (
      settings.ocrMode === 'custom_api' &&
      customUrl.trim() &&
      !/^https?:\/\//i.test(customUrl.trim())
    ) {
      showDialog({
        title: 'Invalid URL',
        message: 'Endpoint URL must start with https:// or http://',
        variant: 'warning',
      });
      return;
    }
    void updateSettings({
      geminiApiKey: geminiKey.trim(),
      customOcrEndpoint: customUrl.trim(),
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast('OCR configuration updated', 'success');
  };

  const handleExportCsv = () => {
    if (expenses.length === 0) {
      showDialog({
        title: 'No data to export',
        message: 'Scan or add at least one expense before exporting CSV.',
        variant: 'info',
      });
      return;
    }
    void exportExpensesToCsv(expenses)
      .then(() => showToast('CSV export ready', 'success'))
      .catch((e) =>
        showDialog({
          title: 'Export failed',
          message: e instanceof Error ? e.message : 'Unable to export CSV.',
          variant: 'danger',
        })
      );
  };

  const handleExportJson = () => {
    if (expenses.length === 0) {
      showDialog({
        title: 'No data to back up',
        message: 'Scan or add at least one expense before backing up.',
        variant: 'info',
      });
      return;
    }
    void exportExpensesToJson(expenses)
      .then(() => showToast('JSON backup ready', 'success'))
      .catch((e) =>
        showDialog({
          title: 'Backup failed',
          message: e instanceof Error ? e.message : 'Unable to export JSON.',
          variant: 'danger',
        })
      );
  };

  const handleClear = () => {
    showDialog({
      title: 'Clear all expenses?',
      message:
        'This removes all saved expenses and scan history from this device. Your settings will stay intact.',
      variant: 'danger',
      actions: [
        { label: 'Cancel', style: 'cancel' },
        {
          label: 'Clear All',
          style: 'destructive',
          onPress: () => {
            void clearAllData();
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            showToast('All local data cleared', 'warning');
          },
        },
      ],
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenFadeIn>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.titleRow}>
            <Ionicons name="settings-outline" size={24} color={colors.primary} />
            <Text style={styles.title}>Settings</Text>
          </View>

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

          {/* Appearance & Currency */}
          <Text style={styles.sectionTitle}>Appearance & Currency</Text>
          <View style={styles.card}>
            <Text style={styles.label}>Theme Mode</Text>
            <View style={styles.segmentRow}>
              {THEME_OPTIONS.map((opt) => {
                const active = settings.themeMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => {
                      void updateSettings({ themeMode: opt.id });
                      void Haptics.selectionAsync();
                    }}
                  >
                    <Ionicons
                      name={opt.icon}
                      size={16}
                      color={active ? colors.inverse : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.rowDivider} />
            <Text style={styles.label}>Currency Symbol</Text>
            <View style={styles.currencyRow}>
              {CURRENCY_OPTIONS.map((sym) => {
                const active = settings.currencySymbol === sym;
                return (
                  <TouchableOpacity
                    key={sym}
                    style={[styles.currencyChip, active && styles.currencyChipActive]}
                    onPress={() => {
                      void updateSettings({ currencySymbol: sym });
                      void Haptics.selectionAsync();
                    }}
                  >
                    <Text style={[styles.currencyText, active && styles.currencyTextActive]}>
                      {sym}
                    </Text>
                  </TouchableOpacity>
                );
              })}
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
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textMuted}
                  value={dailyBudgetInput}
                  onChangeText={setDailyBudgetInput}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Monthly limit ({settings.currencySymbol})</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  placeholderTextColor={colors.textMuted}
                  value={monthlyBudgetInput}
                  onChangeText={setMonthlyBudgetInput}
                />
              </View>
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={saveBudgets}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.inverse} />
              <Text style={styles.saveBtnText}>Save Budget Targets</Text>
            </TouchableOpacity>
          </View>

          {/* Screenshot Checking Rules */}
          <Text style={styles.sectionTitle}>Screenshot Checking Rules</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View style={[styles.ruleIcon, { backgroundColor: colors.warningSoft }]}>
                <Ionicons name="copy-outline" size={18} color={colors.warning} />
              </View>
              <View style={{ flex: 1, marginRight: spacing.md }}>
                <Text style={styles.switchTitle}>Auto-skip duplicate payments</Text>
                <Text style={styles.switchSub}>
                  Unchecks payments already saved from overlapping screenshots
                </Text>
              </View>
              <Switch
                value={settings.autoExcludeDuplicates}
                onValueChange={(val) => {
                  void updateSettings({ autoExcludeDuplicates: val });
                  void Haptics.selectionAsync();
                }}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                thumbColor={isDark ? '#F8FAFC' : '#FFFFFF'}
              />
            </View>
            <View style={styles.rowDivider} />
            <View style={styles.switchRow}>
              <View style={[styles.ruleIcon, { backgroundColor: colors.debitSoft }]}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.debit} />
              </View>
              <View style={{ flex: 1, marginRight: spacing.md }}>
                <Text style={styles.switchTitle}>Auto-skip failed & pending</Text>
                <Text style={styles.switchSub}>
                  Prevents unsuccessful UPI attempts from inflating your spend
                </Text>
              </View>
              <Switch
                value={settings.autoExcludeFailed}
                onValueChange={(val) => {
                  void updateSettings({ autoExcludeFailed: val });
                  void Haptics.selectionAsync();
                }}
                trackColor={{ false: colors.borderStrong, true: colors.primary }}
                thumbColor={isDark ? '#F8FAFC' : '#FFFFFF'}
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
                    onPress={() => {
                      void updateSettings({ ocrMode: opt.id });
                      void Haptics.selectionAsync();
                    }}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={active ? colors.primary : colors.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <View style={styles.ocrTitleRow}>
                        <Ionicons
                          name={opt.icon}
                          size={15}
                          color={active ? colors.primary : colors.textSecondary}
                        />
                        <Text style={styles.switchTitle}>{opt.title}</Text>
                      </View>
                      <Text style={styles.switchSub}>{opt.subtitle}</Text>
                    </View>
                  </TouchableOpacity>
                </React.Fragment>
              );
            })}

            {settings.ocrMode === 'gemini_vision' && (
              <View style={{ marginTop: spacing.md }}>
                <Text style={styles.label}>
                  Gemini API Key {settings.geminiApiKey ? '• Saved ✓' : '(stored locally)'}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="AIza..."
                  placeholderTextColor={colors.textMuted}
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
                <Text style={styles.label}>
                  HTTPS OCR Endpoint URL {settings.customOcrEndpoint ? '• Saved ✓' : ''}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="https://your-api.com/api/parse-upi"
                  placeholderTextColor={colors.textMuted}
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

          {settings.ocrMode === 'on_device' && (
            <>
              <Text style={styles.sectionTitle}>₹ Symbol Detection (Offline)</Text>
              <View style={styles.card}>
                <Text style={[styles.switchSub, { marginBottom: spacing.sm }]}>
                  Choose how the phone reads the ₹ symbol locally without internet.
                </Text>
                {RUPEE_OPTIONS.map((opt, idx) => {
                  const active = settings.rupeeDetectionMode === opt.id;
                  return (
                    <React.Fragment key={opt.id}>
                      {idx > 0 && <View style={styles.rowDivider} />}
                      <TouchableOpacity
                        style={styles.ocrRow}
                        onPress={() => {
                          void updateSettings({ rupeeDetectionMode: opt.id });
                          void Haptics.selectionAsync();
                          showToast(`₹ mode: ${opt.title.replace(' (Default)', '')}`, 'info');
                        }}
                      >
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={active ? colors.primary : colors.textMuted}
                        />
                        <View style={{ flex: 1 }}>
                          <View style={styles.ocrTitleRow}>
                            <Ionicons
                              name={opt.icon}
                              size={15}
                              color={active ? colors.primary : colors.textSecondary}
                            />
                            <Text style={styles.switchTitle}>{opt.title}</Text>
                          </View>
                          <Text style={styles.switchSub}>{opt.subtitle}</Text>
                        </View>
                      </TouchableOpacity>
                    </React.Fragment>
                  );
                })}
              </View>
            </>
          )}

          {/* Export & Reset */}
          <Text style={styles.sectionTitle}>Data & Backup</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.actionRow} onPress={handleExportCsv}>
              <View style={[styles.ruleIcon, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="document-text-outline" size={18} color={colors.primary} />
              </View>
              <Text style={styles.actionText}>Export Expenses as CSV</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
            <View style={styles.rowDivider} />
            <TouchableOpacity style={styles.actionRow} onPress={handleExportJson}>
              <View style={[styles.ruleIcon, { backgroundColor: colors.infoSoft }]}>
                <Ionicons name="cloud-download-outline" size={18} color={colors.info} />
              </View>
              <Text style={styles.actionText}>Backup Full Data (JSON)</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
            <View style={styles.rowDivider} />
            <TouchableOpacity style={styles.actionRow} onPress={handleClear}>
              <View style={[styles.ruleIcon, { backgroundColor: colors.debitSoft }]}>
                <Ionicons name="trash-outline" size={18} color={colors.debit} />
              </View>
              <Text style={[styles.actionText, { color: colors.debit }]}>
                Clear All Local Data
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.version}>
            AutoHisab v{appVersion} (build {buildCode}) • React Native & Expo
          </Text>
        </ScrollView>
      </ScreenFadeIn>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: spacing.lg,
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
    },
    statsCard: {
      flexDirection: 'row',
      backgroundColor: colors.darkCard,
      borderRadius: radius.lg,
      padding: spacing.lg,
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: '#1E293B',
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
      color: '#FFFFFF',
    },
    statLabel: {
      fontSize: 12,
      color: '#94A3B8',
      marginTop: 2,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      marginBottom: spacing.sm,
      marginTop: spacing.xs,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    segmentRow: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.md,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
    },
    segmentBtnActive: {
      backgroundColor: colors.primary,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.inverse,
    },
    currencyRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    currencyChip: {
      width: 48,
      height: 40,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currencyChipActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    currencyText: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    currencyTextActive: {
      color: colors.primary,
    },
    inputRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    label: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 6,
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
      flexDirection: 'row',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: spacing.sm + 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      color: colors.inverse,
      fontSize: 14,
      fontWeight: '700',
    },
    ruleIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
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
    ocrTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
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
      lineHeight: 17,
    },
    rowDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.sm,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.xs + 2,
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
