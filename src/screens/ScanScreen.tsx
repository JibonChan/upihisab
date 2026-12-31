import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { CATEGORIES, getCategoryMeta } from '../constants/categories';
import { SAMPLE_SCREENSHOTS } from '../constants/sampleScreenshots';
import { useApp } from '../context/AppContext';
import { markDuplicates } from '../services/deduplicator';
import { extractTextFromScreenshot } from '../services/ocrService';
import {
  normalizeStructuredTransactions,
  parseUpiScreenshotText,
} from '../services/upiParser';
import { colors, radius, spacing } from '../theme';
import type {
  ExpenseCategoryId,
  OcrMode,
  ParsedTransaction,
  PaymentApp,
} from '../types';
import { formatCurrency } from '../utils/format';

export function ScanScreen() {
  const { expenses, settings, importParsedTransactions } = useApp();

  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [rawText, setRawText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [detectedSource, setDetectedSource] = useState<PaymentApp>('other');
  const [engineUsed, setEngineUsed] = useState<OcrMode>(settings.ocrMode);
  const [parsedItems, setParsedItems] = useState<ParsedTransaction[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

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
    const checked = markDuplicates(items, expenses, settings.autoExcludeDuplicates);
    setDetectedSource(source);
    setEngineUsed(engine);
    setParsedItems(checked);
  };

  const handlePickScreenshots = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Photo access required',
        'Please allow access to your photo library to upload GPay or PhonePe screenshots.'
      );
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
    await processImages(uris);
  };

  const handleTakePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Camera access required',
        'Please allow camera access to photograph payment history.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      quality: 0.9,
    });

    if (result.canceled || result.assets.length === 0) return;
    const uris = [result.assets[0].uri];
    setSelectedImages(uris);
    setWarning(null);
    await processImages(uris);
  };

  const processImages = async (uris: string[]) => {
    setIsScanning(true);
    setParsedItems([]);
    setWarning(null);

    try {
      const allTransactions: ParsedTransaction[] = [];
      let combinedRaw = '';
      let firstSource: PaymentApp = 'other';
      let lastEngine: OcrMode = settings.ocrMode;

      for (const uri of uris) {
        const ocr = await extractTextFromScreenshot(uri, settings);
        lastEngine = ocr.engineUsed;

        if (ocr.warning) {
          setWarning(ocr.warning);
          setShowPasteBox(true);
        }

        if (ocr.structuredTransactions && ocr.structuredTransactions.length > 0) {
          const src = ocr.detectedApp ?? 'other';
          if (firstSource === 'other') firstSource = src;
          allTransactions.push(
            ...normalizeStructuredTransactions(ocr.structuredTransactions, src, {
              autoExcludeFailed: settings.autoExcludeFailed,
            })
          );
          if (ocr.rawText) combinedRaw += `${ocr.rawText}\n\n`;
        } else if (ocr.rawText.trim()) {
          combinedRaw += `${ocr.rawText}\n\n`;
          const parsed = parseUpiScreenshotText(ocr.rawText, {
            autoExcludeFailed: settings.autoExcludeFailed,
          });
          if (firstSource === 'other') firstSource = parsed.source;
          allTransactions.push(...parsed.transactions);
        }
      }

      setRawText(combinedRaw.trim());
      if (allTransactions.length > 0) {
        applyParsedResults(allTransactions, firstSource, lastEngine);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (!warning) {
        setShowPasteBox(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to scan screenshot.';
      setWarning(msg);
      setShowPasteBox(true);
    } finally {
      setIsScanning(false);
    }
  };

  const handleParseText = (textToParse = rawText, sourceOverride?: PaymentApp) => {
    if (!textToParse.trim()) {
      Alert.alert('No text to parse', 'Paste OCR text or pick a sample screenshot.');
      return;
    }
    const result = parseUpiScreenshotText(textToParse, {
      sourceOverride,
      autoExcludeFailed: settings.autoExcludeFailed,
    });
    setWarning(null);
    applyParsedResults(result.transactions, result.source, 'sample');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleTrySample = (sampleId: string) => {
    const sample = SAMPLE_SCREENSHOTS.find((s) => s.id === sampleId);
    if (!sample) return;
    const text = sample.getOcrText();
    setSelectedImages([]);
    setRawText(text);
    setWarning(null);
    const result = parseUpiScreenshotText(text, {
      sourceOverride: sample.source,
      autoExcludeFailed: settings.autoExcludeFailed,
    });
    applyParsedResults(result.transactions, result.source, 'sample');
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const toggleItem = (tempId: string) => {
    setParsedItems((prev) =>
      prev.map((item) =>
        item.tempId === tempId ? { ...item, selected: !item.selected } : item
      )
    );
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
      Alert.alert('Nothing selected', 'Select at least one transaction to import.');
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
    Alert.alert(
      'Expenses Imported',
      `Added ${importedCount} transaction${importedCount === 1 ? '' : 's'} to your expense tracker.${
        summary.duplicates > 0 ? `\nSkipped ${summary.duplicates} duplicate(s).` : ''
      }`
    );
    setParsedItems([]);
    setSelectedImages([]);
    setRawText('');
    setEditingId(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Scan Screenshot</Text>
        <Text style={styles.subtitle}>
          Upload GPay or PhonePe daily payment history. We check for failed payments and duplicates before saving.
        </Text>

        {/* Upload Actions */}
        <View style={styles.uploadCard}>
          <View style={styles.uploadBtnRow}>
            <TouchableOpacity style={styles.primaryBtn} onPress={handlePickScreenshots}>
              <Ionicons name="images-outline" size={20} color={colors.inverse} />
              <Text style={styles.primaryBtnText}>Choose Screenshots</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleTakePhoto}>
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

        {/* Quick Sample Tests */}
        <View style={styles.sampleSection}>
          <Text style={styles.smallHeading}>Try instant sample screenshots</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {SAMPLE_SCREENSHOTS.map((sample) => (
              <TouchableOpacity
                key={sample.id}
                style={styles.sampleChip}
                onPress={() => handleTrySample(sample.id)}
              >
                <View
                  style={[
                    styles.sampleDot,
                    {
                      backgroundColor:
                        sample.source === 'gpay' ? colors.gpay : colors.phonepe,
                    },
                  ]}
                />
                <View>
                  <Text style={styles.sampleLabel}>{sample.label}</Text>
                  <Text style={styles.sampleDesc} numberOfLines={1}>
                    {sample.description}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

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
            <TouchableOpacity style={styles.parseBtn} onPress={() => handleParseText()}>
              <Ionicons name="sparkles-outline" size={16} color={colors.inverse} />
              <Text style={styles.parseBtnText}>Check & Extract Expenses</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Loading indicator */}
        {isScanning && (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Reading screenshot & checking duplicates...</Text>
          </View>
        )}

        {/* Review Results */}
        {parsedItems.length > 0 && (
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
                  {(item.isDuplicate || item.status === 'failed' || item.status === 'pending') && (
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
                            {item.status.toUpperCase()} — excluded by default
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
                      {isEditing ? 'Done editing' : 'Edit merchant / category'}
                    </Text>
                  </TouchableOpacity>

                  {isEditing && (
                    <View style={styles.editPanel}>
                      <TextInput
                        style={styles.editInput}
                        value={item.merchant}
                        onChangeText={(val) => updateItemField(item.tempId, 'merchant', val)}
                        placeholder="Merchant name"
                      />
                      <TextInput
                        style={styles.editInput}
                        value={String(item.amount)}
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
                                backgroundColor: c.bgColor,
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
    marginBottom: spacing.lg,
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
  sampleSection: {
    marginBottom: spacing.lg,
  },
  smallHeading: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  sampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    marginRight: spacing.sm,
    maxWidth: 230,
  },
  sampleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sampleLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  sampleDesc: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 1,
  },
  warningBox: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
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
  },
  parseBtnText: {
    color: colors.inverse,
    fontSize: 14,
    fontWeight: '700',
  },
  loadingCard: {
    alignItems: 'center',
    padding: spacing.xxl,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: 13,
    color: colors.textSecondary,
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
    opacity: 0.7,
  },
  txCardDuplicate: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFDF5',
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
  },
  dupBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#92400E',
  },
  failBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.debitSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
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
