import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { MIN_SCAN_ANIMATION_MS, ScanningOverlay } from '../components/ScanningOverlay';
import { ScreenFadeIn } from '../components/ScreenFadeIn';
import { CATEGORIES, getCategoryMeta } from '../constants/categories';
import { useApp, useTheme } from '../context/AppContext';
import { useFeedback } from '../context/FeedbackContext';
import { markDuplicates } from '../services/deduplicator';
import { extractTextFromScreenshot } from '../services/ocrService';
import {
  normalizeStructuredTransactions,
  parseUpiScreenshotText,
} from '../services/upiParser';
import { radius, spacing, type ThemeColors } from '../theme';
import type {
  ExpenseCategoryId,
  OcrMode,
  ParsedTransaction,
  PaymentApp,
} from '../types';
import { formatCurrency } from '../utils/format';

export function ScanScreen() {
  const { expenses, settings, importParsedTransactions } = useApp();
  const { colors, isDark } = useTheme();
  const { showDialog, showToast } = useFeedback();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [rawText, setRawText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [detectedSource, setDetectedSource] = useState<PaymentApp>('other');
  const [engineUsed, setEngineUsed] = useState<OcrMode>(settings.ocrMode);
  const [parsedItems, setParsedItems] = useState<ParsedTransaction[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [scanStep, setScanStep] = useState('Initializing OCR...');
  const [warning, setWarning] = useState<string | null>(null);
  const [fixedSevenNotice, setFixedSevenNotice] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const prevRulesRef = useRef({
    autoExcludeDuplicates: settings.autoExcludeDuplicates,
    autoExcludeFailed: settings.autoExcludeFailed,
  });

  // Live re-apply Screenshot Checking Rules whenever user toggles them in Settings
  useEffect(() => {
    const prev = prevRulesRef.current;
    if (
      prev.autoExcludeDuplicates === settings.autoExcludeDuplicates &&
      prev.autoExcludeFailed === settings.autoExcludeFailed
    ) {
      return;
    }
    prevRulesRef.current = {
      autoExcludeDuplicates: settings.autoExcludeDuplicates,
      autoExcludeFailed: settings.autoExcludeFailed,
    };
    setParsedItems((current) => {
      if (current.length === 0) return current;
      const resetSelected = current.map((item) => {
        const isFailedOrPending = item.status === 'failed' || item.status === 'pending';
        return {
          ...item,
          selected: isFailedOrPending ? !settings.autoExcludeFailed : true,
        };
      });
      return markDuplicates(resetSelected, expenses, settings.autoExcludeDuplicates);
    });
  }, [settings.autoExcludeDuplicates, settings.autoExcludeFailed, expenses]);

  const summary = useMemo(() => {
    const selected = parsedItems.filter((i) => i.selected);
    const totalDebit = selected
      .filter((i) => i.type === 'debit')
      .reduce((s, i) => s + i.amount, 0);
    const duplicates = parsedItems.filter((i) => i.isDuplicate).length;
    const failed = parsedItems.filter(
      (i) => i.status === 'failed' || i.status === 'pending'
    ).length;
    return {
      totalFound: parsedItems.length,
      selectedCount: selected.length,
      totalDebit,
      duplicates,
      failed,
    };
  }, [parsedItems]);

  const applyParsedResults = (
    items: ParsedTransaction[],
    source: PaymentApp,
    engine: OcrMode
  ) => {
    const withFailedRule = items.map((item) => {
      const isFailedOrPending = item.status === 'failed' || item.status === 'pending';
      if (isFailedOrPending && settings.autoExcludeFailed) {
        return { ...item, selected: false };
      }
      return item;
    });
    const checked = markDuplicates(withFailedRule, expenses, settings.autoExcludeDuplicates);
    setDetectedSource(source);
    setEngineUsed(engine);
    setParsedItems(checked);
  };

  const ensureMinAnimationDuration = async (startedAt: number) => {
    const elapsed = Date.now() - startedAt;
    const remaining = MIN_SCAN_ANIMATION_MS - elapsed;
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
  };

  const handlePickScreenshots = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showDialog({
        title: 'Photo access required',
        message: 'Please allow access to your photo library to upload GPay or PhonePe screenshots.',
        variant: 'warning',
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.9,
    });

    if (result.canceled || result.assets.length === 0) return;

    const uris = result.assets.map((a) => a.uri);
    setSelectedImages(uris);
    setWarning(null);
    setFixedSevenNotice(false);
    await processImages(uris);
  };

  const handleTakePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showDialog({
        title: 'Camera access required',
        message: 'Please allow camera access to photograph payment history.',
        variant: 'warning',
      });
      return;
    }

    const result = await ImagePicker.launchCameraAsync({ quality: 0.9 });
    if (result.canceled || result.assets.length === 0) return;

    const uris = [result.assets[0].uri];
    setSelectedImages(uris);
    setWarning(null);
    setFixedSevenNotice(false);
    await processImages(uris);
  };

  const processImages = async (uris: string[]) => {
    const startedAt = Date.now();
    setIsScanning(true);
    setParsedItems([]);
    setWarning(null);
    setFixedSevenNotice(false);

    try {
      const allTransactions: ParsedTransaction[] = [];
      let combinedRaw = '';
      let firstSource: PaymentApp = 'other';
      let lastEngine: OcrMode = settings.ocrMode;
      let hadWarning = false;
      let anySevenFix = false;

      for (let i = 0; i < uris.length; i++) {
        const uri = uris[i];
        setScanStep(
          uris.length > 1
            ? `Reading screenshot ${i + 1} of ${uris.length}...`
            : 'Reading text with on-device ML Kit OCR...'
        );
        const ocr = await extractTextFromScreenshot(uri, settings);
        lastEngine = ocr.engineUsed;

        if (ocr.warning) {
          hadWarning = true;
          setWarning(ocr.warning);
          setShowPasteBox(true);
        }

        if (ocr.structuredTransactions && ocr.structuredTransactions.length > 0) {
          setScanStep('Matching transactions & categories...');
          const src = ocr.detectedApp ?? 'other';
          if (firstSource === 'other') firstSource = src;
          allTransactions.push(
            ...normalizeStructuredTransactions(ocr.structuredTransactions, src, {
              autoExcludeFailed: settings.autoExcludeFailed,
            })
          );
          if (ocr.rawText) combinedRaw += `${ocr.rawText}\n\n`;
        } else if (ocr.rawText.trim()) {
          setScanStep('Checking for duplicates & failed payments...');
          combinedRaw += `${ocr.rawText}\n\n`;
          const parsed = parseUpiScreenshotText(ocr.rawText, {
            autoExcludeFailed: settings.autoExcludeFailed,
          });
          if (parsed.fixedRupeeSevenMisread) anySevenFix = true;
          if (firstSource === 'other') firstSource = parsed.source;
          allTransactions.push(...parsed.transactions);
        }
      }

      // Guarantee at least 2 full smooth sweep cycles so user clearly sees scan progress
      await ensureMinAnimationDuration(startedAt);

      setRawText(combinedRaw.trim());
      setFixedSevenNotice(anySevenFix);
      if (allTransactions.length > 0) {
        applyParsedResults(allTransactions, firstSource, lastEngine);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (!hadWarning) {
        setShowPasteBox(true);
        if (combinedRaw.trim()) {
          setWarning(
            'OCR read text from your screenshot, but no payment rows were automatically recognized. Review the text below and tap "Check & Extract Expenses".'
          );
        }
      }
    } catch (err) {
      await ensureMinAnimationDuration(startedAt);
      const msg = err instanceof Error ? err.message : 'Unable to scan screenshot.';
      setWarning(msg);
      setShowPasteBox(true);
    } finally {
      setIsScanning(false);
    }
  };

  const handleParseText = async (textToParse = rawText, sourceOverride?: PaymentApp) => {
    Keyboard.dismiss();
    const cleaned = textToParse.trim();
    if (!cleaned) {
      showDialog({
        title: 'No text to parse',
        message: 'Upload a screenshot or paste OCR text first.',
        variant: 'info',
      });
      return;
    }

    const startedAt = Date.now();
    setIsParsing(true);
    setScanStep('Detecting payment rows & amounts...');
    setWarning(null);
    setFixedSevenNotice(false);

    try {
      const result = parseUpiScreenshotText(cleaned, {
        sourceOverride,
        autoExcludeFailed: settings.autoExcludeFailed,
        rupeeDetectionMode: settings.rupeeDetectionMode,
      });

      setScanStep('Checking duplicates & failed payments...');
      await ensureMinAnimationDuration(startedAt);

      if (result.transactions.length === 0) {
        const msg =
          'No transactions could be extracted from this text. Make sure each payment line includes a merchant name and amount (e.g. "Blinkit ₹297" or "Blinkit 297" followed by a date like "30 December").';
        setWarning(msg);
        setParsedItems([]);
        showDialog({
          title: 'No expenses found',
          message: msg,
          variant: 'warning',
        });
        return;
      }

      setWarning(null);
      setFixedSevenNotice(Boolean(result.fixedRupeeSevenMisread));
      applyParsedResults(
        result.transactions,
        result.source,
        selectedImages.length > 0 ? 'on_device' : engineUsed
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(
        `Found ${result.transactions.length} transaction${result.transactions.length === 1 ? '' : 's'}`,
        'success'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const toggleItem = (tempId: string) => {
    setParsedItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, selected: !item.selected } : item
      )
    );
    void Haptics.selectionAsync();
  };

  const updateItemField = <K extends keyof ParsedTransaction>(
    tempId: string,
    key: K,
    value: ParsedTransaction[K]
  ) => {
    setParsedItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [key]: value } : item))
    );
  };

  const handleImport = async () => {
    if (summary.selectedCount === 0) {
      showDialog({
        title: 'Nothing selected',
        message: 'Select at least one transaction to import.',
        variant: 'info',
      });
      return;
    }

    const importedCount = await importParsedTransactions(parsedItems, {
      source: detectedSource,
      imageUri: selectedImages[0],
      totalFound: summary.totalFound,
      duplicateCount: summary.duplicates,
      failedCount: summary.failed,
      ocrEngine: engineUsed,
    });

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showDialog({
      title: 'Expenses Imported',
      message: `Added ${importedCount} transaction${importedCount === 1 ? '' : 's'} to your expense tracker.${
        summary.duplicates > 0 ? `\nFlagged ${summary.duplicates} duplicate(s).` : ''
      }`,
      variant: 'success',
    });
    setParsedItems([]);
    setSelectedImages([]);
    setRawText('');
    setFixedSevenNotice(false);
    setEditingId(null);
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
            <Ionicons name="scan-outline" size={24} color={colors.primary} />
            <Text style={styles.title}>Scan Screenshot</Text>
          </View>
          <Text style={styles.subtitle}>
            Upload GPay or PhonePe daily payment history. We check for failed payments, duplicates, and OCR ₹ misreads before saving.
          </Text>

          {/* Upload Actions */}
          <View style={styles.uploadCard}>
            <View style={styles.uploadBtnRow}>
              <TouchableOpacity
                style={styles.primaryBtn}
                activeOpacity={0.85}
                onPress={handlePickScreenshots}
              >
                <Ionicons name="images-outline" size={20} color={colors.inverse} />
                <Text style={styles.primaryBtnText}>Choose Screenshots</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                activeOpacity={0.75}
                onPress={handleTakePhoto}
              >
                <Ionicons name="camera-outline" size={20} color={colors.primary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.pasteToggle}
              onPress={() => setShowPasteBox((v) => !v)}
            >
              <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
              <Text style={styles.pasteToggleText}>
                {showPasteBox ? 'Hide pasted OCR text' : 'Or paste transaction history text'}
              </Text>
            </TouchableOpacity>

            {selectedImages.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.previewRow}
              >
                {selectedImages.map((uri) => (
                  <Image key={uri} source={{ uri }} style={styles.thumb} />
                ))}
              </ScrollView>
            )}
          </View>

          {/* Active Checking Rules indicator */}
          <View style={styles.rulesStrip}>
            <View
              style={[
                styles.rulePill,
                {
                  backgroundColor: settings.autoExcludeDuplicates
                    ? colors.primarySoft
                    : colors.surfaceMuted,
                  borderColor: settings.autoExcludeDuplicates
                    ? colors.primaryLight
                    : colors.border,
                },
              ]}
            >
              <Ionicons
                name={
                  settings.autoExcludeDuplicates
                    ? 'checkmark-circle'
                    : 'remove-circle-outline'
                }
                size={13}
                color={
                  settings.autoExcludeDuplicates ? colors.primary : colors.textMuted
                }
              />
              <Text
                style={[
                  styles.rulePillText,
                  {
                    color: settings.autoExcludeDuplicates
                      ? colors.primaryDark
                      : colors.textSecondary,
                  },
                ]}
              >
                Skip duplicates: {settings.autoExcludeDuplicates ? 'ON' : 'OFF'}
              </Text>
            </View>

            <View
              style={[
                styles.rulePill,
                {
                  backgroundColor: settings.autoExcludeFailed
                    ? colors.primarySoft
                    : colors.surfaceMuted,
                  borderColor: settings.autoExcludeFailed
                    ? colors.primaryLight
                    : colors.border,
                },
              ]}
            >
              <Ionicons
                name={
                  settings.autoExcludeFailed ? 'checkmark-circle' : 'remove-circle-outline'
                }
                size={13}
                color={settings.autoExcludeFailed ? colors.primary : colors.textMuted}
              />
              <Text
                style={[
                  styles.rulePillText,
                  {
                    color: settings.autoExcludeFailed
                      ? colors.primaryDark
                      : colors.textSecondary,
                  },
                ]}
              >
                Skip failed: {settings.autoExcludeFailed ? 'ON' : 'OFF'}
              </Text>
            </View>
          </View>

          {/* Auto-fix ₹->7 notice */}
          {fixedSevenNotice && (
            <View style={styles.infoBox}>
              <Ionicons name="sparkles-outline" size={16} color={colors.info} />
              <Text style={styles.infoText}>
                Auto-corrected leading "7" misread from the ₹ symbol on dark-mode OCR. Please double-check amounts below.
              </Text>
            </View>
          )}

          {/* Warning banner */}
          {warning && (
            <View style={styles.warningBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          )}

          {/* Paste Box */}
          {showPasteBox && (
            <View style={styles.pasteCard}>
              <Text style={styles.smallHeading}>Payment history text</Text>
              <TextInput
                style={styles.pasteInput}
                multiline
                placeholder="Paste text from Google Lens / iOS Live Text / GPay / PhonePe screenshot..."
                placeholderTextColor={colors.textMuted}
                value={rawText}
                onChangeText={setRawText}
              />
              <TouchableOpacity
                style={[styles.parseBtn, (isParsing || isScanning) && { opacity: 0.7 }]}
                disabled={isParsing || isScanning}
                onPress={() => void handleParseText()}
              >
                {isParsing ? (
                  <ActivityIndicator size="small" color={colors.inverse} />
                ) : (
                  <Ionicons name="sparkles-outline" size={16} color={colors.inverse} />
                )}
                <Text style={styles.parseBtnText}>
                  {isParsing ? 'Extracting Expenses...' : 'Check & Extract Expenses'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Animated Loading Overlay (at least 2 full sweep cycles) */}
          {(isScanning || isParsing) && (
            <ScanningOverlay
              title={isScanning ? 'Scanning screenshot...' : 'Extracting expenses...'}
              subtitle={
                isScanning
                  ? 'Analyzing GPay / PhonePe payment history'
                  : 'Parsing merchants, amounts & duplicates'
              }
              stepLabel={scanStep}
            />
          )}

          {/* Review Results */}
          {parsedItems.length > 0 && !(isScanning || isParsing) && (
            <View style={styles.reviewSection}>
              <View style={styles.reviewHeader}>
                <Text style={styles.sectionTitle}>
                  Review Extracted ({summary.totalFound})
                </Text>
                <View
                  style={[
                    styles.sourcePill,
                    {
                      backgroundColor:
                        detectedSource === 'gpay'
                          ? colors.gpaySoft
                          : detectedSource === 'phonepe'
                            ? colors.phonepeSoft
                            : colors.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.sourcePillText,
                      {
                        color:
                          detectedSource === 'gpay'
                            ? colors.gpay
                            : detectedSource === 'phonepe'
                              ? colors.phonepe
                              : colors.textSecondary,
                      },
                    ]}
                  >
                    {detectedSource === 'gpay'
                      ? 'GPay Detected'
                      : detectedSource === 'phonepe'
                        ? 'PhonePe Detected'
                        : 'UPI History'}
                  </Text>
                </View>
              </View>

              {/* Verification stats */}
              <View style={styles.statsStrip}>
                <View style={styles.statPill}>
                  <Text style={styles.statValue}>{summary.selectedCount}</Text>
                  <Text style={styles.statLabel}>Selected</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={[styles.statValue, { color: colors.warning }]}>
                    {summary.duplicates}
                  </Text>
                  <Text style={styles.statLabel}>Duplicates</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={[styles.statValue, { color: colors.debit }]}>
                    {summary.failed}
                  </Text>
                  <Text style={styles.statLabel}>Failed/Pend</Text>
                </View>
                <View style={styles.statPill}>
                  <Text style={[styles.statValue, { color: colors.primary }]}>
                    {formatCurrency(summary.totalDebit, settings.currencySymbol)}
                  </Text>
                  <Text style={styles.statLabel}>Spend</Text>
                </View>
              </View>

              {parsedItems.map((item) => {
                const cat = getCategoryMeta(item.category);
                const isEditing = editingId === item.tempId;

                return (
                  <View
                    key={item.tempId}
                    style={[
                      styles.txCard,
                      !item.selected && styles.txCardMuted,
                      item.isDuplicate && styles.txCardDuplicate,
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.txMainRow}
                      onPress={() => toggleItem(item.tempId)}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={item.selected ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={item.selected ? colors.primary : colors.textMuted}
                      />
                      <View style={{ flex: 1, marginHorizontal: spacing.sm }}>
                        <Text style={styles.txMerchant} numberOfLines={1}>
                          {item.merchant}
                        </Text>
                        <Text style={styles.txMeta}>
                          {cat.label} • {item.date}
                          {item.time ? ` • ${item.time}` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          style={[
                            styles.txAmount,
                            {
                              color:
                                item.type === 'credit' ? colors.credit : colors.text,
                            },
                          ]}
                        >
                          {item.type === 'credit' ? '+' : '-'}
                          {formatCurrency(item.amount, settings.currencySymbol)}
                        </Text>
                        <Text style={styles.confidenceText}>
                          {Math.round(item.confidence * 100)}% match
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {/* Flags */}
                    {(item.isDuplicate ||
                      item.status === 'failed' ||
                      item.status === 'pending') && (
                      <View style={styles.flagRow}>
                        {item.isDuplicate && (
                          <View style={styles.dupBadge}>
                            <Ionicons name="copy-outline" size={12} color={colors.warning} />
                            <Text style={styles.dupBadgeText}>
                              {item.duplicateReason ?? 'Duplicate detected'}
                            </Text>
                          </View>
                        )}
                        {(item.status === 'failed' || item.status === 'pending') && (
                          <View style={styles.failBadge}>
                            <Ionicons
                              name="alert-circle-outline"
                              size={12}
                              color={colors.debit}
                            />
                            <Text style={styles.failBadgeText}>
                              {item.status.toUpperCase()} —{' '}
                              {settings.autoExcludeFailed ? 'auto-excluded' : 'included'}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    {/* Quick Edit */}
                    <TouchableOpacity
                      style={styles.editToggle}
                      onPress={() => setEditingId(isEditing ? null : item.tempId)}
                    >
                      <Text style={styles.editToggleText}>
                        {isEditing ? 'Done editing' : 'Edit merchant / amount / category'}
                      </Text>
                    </TouchableOpacity>

                    {isEditing && (
                      <View style={styles.editPanel}>
                        <TextInput
                          style={styles.editInput}
                          value={item.merchant}
                          placeholderTextColor={colors.textMuted}
                          onChangeText={(val) => updateItemField(item.tempId, 'merchant', val)}
                          placeholder="Merchant name"
                        />
                        <TextInput
                          style={styles.editInput}
                          value={String(item.amount)}
                          placeholderTextColor={colors.textMuted}
                          keyboardType="decimal-pad"
                          onChangeText={(val) => {
                            const num = parseFloat(val);
                            if (!isNaN(num)) updateItemField(item.tempId, 'amount', num);
                          }}
                          placeholder="Amount"
                        />
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          {CATEGORIES.map((c) => (
                            <TouchableOpacity
                              key={c.id}
                              style={[
                                styles.miniCatChip,
                                item.category === c.id && {
                                  backgroundColor: isDark ? `${c.color}26` : c.bgColor,
                                  borderColor: c.color,
                                },
                              ]}
                              onPress={() =>
                                updateItemField(
                                  item.tempId,
                                  'category',
                                  c.id as ExpenseCategoryId
                                )
                              }
                            >
                              <Text
                                style={[
                                  styles.miniCatText,
                                  item.category === c.id && {
                                    color: c.color,
                                    fontWeight: '700',
                                  },
                                ]}
                              >
                                {c.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                );
              })}

              <TouchableOpacity style={styles.importBtn} onPress={handleImport}>
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.inverse} />
                <Text style={styles.importBtnText}>
                  Import {summary.selectedCount} Transaction
                  {summary.selectedCount === 1 ? '' : 's'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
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
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 4,
      marginBottom: spacing.lg,
      lineHeight: 19,
    },
    uploadCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    uploadBtnRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    primaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      backgroundColor: colors.primary,
      paddingVertical: spacing.md + 2,
      borderRadius: radius.md,
    },
    primaryBtnText: {
      color: colors.inverse,
      fontSize: 15,
      fontWeight: '700',
    },
    secondaryBtn: {
      width: 52,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.primaryLight,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pasteToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: spacing.md,
    },
    pasteToggleText: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    previewRow: {
      marginTop: spacing.md,
    },
    thumb: {
      width: 68,
      height: 112,
      borderRadius: radius.sm,
      marginRight: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rulesStrip: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    rulePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
    },
    rulePillText: {
      fontSize: 11,
      fontWeight: '700',
    },
    infoBox: {
      flexDirection: 'row',
      gap: spacing.sm,
      backgroundColor: colors.infoSoft,
      borderWidth: 1,
      borderColor: colors.info,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    infoText: {
      flex: 1,
      fontSize: 12,
      color: colors.info,
      lineHeight: 18,
    },
    smallHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
      marginBottom: spacing.sm,
    },
    warningBox: {
      flexDirection: 'row',
      gap: spacing.sm,
      backgroundColor: colors.warningSoft,
      borderWidth: 1,
      borderColor: colors.warning,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    warningText: {
      flex: 1,
      fontSize: 12,
      color: colors.warning,
      lineHeight: 18,
    },
    pasteCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    pasteInput: {
      minHeight: 120,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      fontSize: 13,
      color: colors.text,
      textAlignVertical: 'top',
    },
    parseBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.darkCard,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      marginTop: spacing.sm,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    parseBtnText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
    },
    reviewSection: {
      marginTop: spacing.sm,
    },
    reviewHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.sm,
    },
    sectionTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
    },
    sourcePill: {
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    sourcePillText: {
      fontSize: 11,
      fontWeight: '700',
    },
    statsStrip: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: spacing.sm + 2,
      marginBottom: spacing.md,
    },
    statPill: {
      flex: 1,
      alignItems: 'center',
    },
    statValue: {
      fontSize: 15,
      fontWeight: '800',
      color: colors.text,
    },
    statLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 1,
    },
    txCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    txCardMuted: {
      opacity: 0.65,
    },
    txCardDuplicate: {
      borderColor: colors.warning,
      backgroundColor: colors.warningSoft,
    },
    txMainRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    txMerchant: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
    },
    txMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    txAmount: {
      fontSize: 15,
      fontWeight: '700',
    },
    confidenceText: {
      fontSize: 10,
      color: colors.textMuted,
      marginTop: 2,
    },
    flagRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: spacing.sm,
    },
    dupBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.warningSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.warning,
    },
    dupBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.warning,
    },
    failBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.debitSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.debit,
    },
    failBadgeText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.debit,
    },
    editToggle: {
      marginTop: spacing.xs + 2,
      alignSelf: 'flex-start',
      paddingLeft: 30,
    },
    editToggleText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    editPanel: {
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    editInput: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      fontSize: 14,
      color: colors.text,
    },
    miniCatChip: {
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: 6,
    },
    miniCatText: {
      fontSize: 11,
      color: colors.textSecondary,
    },
    importBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      backgroundColor: colors.primary,
      paddingVertical: spacing.md + 3,
      borderRadius: radius.md,
      marginTop: spacing.md,
    },
    importBtnText: {
      color: colors.inverse,
      fontSize: 16,
      fontWeight: '700',
    },
  });
