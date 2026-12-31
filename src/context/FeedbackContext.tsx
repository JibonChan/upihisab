import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './AppContext';
import { radius, spacing, type ThemeColors } from '../theme';

export type FeedbackVariant = 'info' | 'success' | 'warning' | 'danger';

export interface DialogAction {
  label: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

export interface DialogOptions {
  title: string;
  message: string;
  variant?: FeedbackVariant;
  actions?: DialogAction[];
}

export interface ToastOptions {
  message: string;
  variant?: FeedbackVariant;
  durationMs?: number;
}

interface FeedbackContextValue {
  showDialog: (options: DialogOptions) => void;
  showToast: (options: ToastOptions | string, variant?: FeedbackVariant) => void;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

const VARIANT_META: Record<
  FeedbackVariant,
  { icon: keyof typeof Ionicons.glyphMap }
> = {
  info: { icon: 'information-circle' },
  success: { icon: 'checkmark-circle' },
  warning: { icon: 'warning' },
  danger: { icon: 'alert-circle' },
};

function getVariantColors(colors: ThemeColors, variant: FeedbackVariant) {
  switch (variant) {
    case 'success':
      return { fg: colors.credit, bg: colors.creditSoft };
    case 'warning':
      return { fg: colors.warning, bg: colors.warningSoft };
    case 'danger':
      return { fg: colors.debit, bg: colors.debitSoft };
    case 'info':
    default:
      return { fg: colors.primary, bg: colors.primarySoft };
  }
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors), [colors]);

  // Dialog state
  const [dialog, setDialog] = useState<DialogOptions | null>(null);
  const dialogScale = useRef(new Animated.Value(0.92)).current;
  const dialogOpacity = useRef(new Animated.Value(0)).current;

  // Toast state
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const toastY = useRef(new Animated.Value(-100)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeDialog = useCallback(() => {
    Animated.parallel([
      Animated.timing(dialogOpacity, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(dialogScale, {
        toValue: 0.94,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => setDialog(null));
  }, [dialogOpacity, dialogScale]);

  const showDialog = useCallback(
    (options: DialogOptions) => {
      setDialog(options);
      dialogScale.setValue(0.9);
      dialogOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(dialogOpacity, {
          toValue: 1,
          duration: 190,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(dialogScale, {
          toValue: 1,
          friction: 7,
          tension: 90,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [dialogOpacity, dialogScale]
  );

  const dismissToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    Animated.parallel([
      Animated.timing(toastY, {
        toValue: -100,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setToast(null));
  }, [toastOpacity, toastY]);

  const showToast = useCallback(
    (input: ToastOptions | string, variant: FeedbackVariant = 'success') => {
      const options: ToastOptions =
        typeof input === 'string' ? { message: input, variant } : input;
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
        toastTimer.current = null;
      }
      setToast(options);
      toastY.setValue(-90);
      toastOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(toastY, {
          toValue: 0,
          friction: 8,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      toastTimer.current = setTimeout(() => {
        dismissToast();
      }, options.durationMs ?? 2600);
    },
    [dismissToast, toastOpacity, toastY]
  );

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const value = useMemo<FeedbackContextValue>(
    () => ({ showDialog, showToast }),
    [showDialog, showToast]
  );

  const dialogVariant = dialog?.variant ?? 'info';
  const dialogTone = getVariantColors(colors, dialogVariant);
  const dialogActions: DialogAction[] =
    dialog?.actions && dialog.actions.length > 0
      ? dialog.actions
      : [{ label: 'Got it', style: 'default' }];

  const toastVariant = toast?.variant ?? 'success';
  const toastTone = getVariantColors(colors, toastVariant);

  return (
    <FeedbackContext.Provider value={value}>
      {children}

      {/* Custom In-App Popup Dialog */}
      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeDialog}
      >
        <Animated.View style={[styles.backdrop, { opacity: dialogOpacity }]}>
          <Pressable
            style={styles.backdropPress}
            onPress={() => {
              if (dialogActions.length === 1) closeDialog();
            }}
          />
          <Animated.View
            style={[
              styles.dialogCard,
              { transform: [{ scale: dialogScale }], opacity: dialogOpacity },
            ]}
          >
            <View style={[styles.iconBadge, { backgroundColor: dialogTone.bg }]}>
              <Ionicons
                name={VARIANT_META[dialogVariant].icon}
                size={28}
                color={dialogTone.fg}
              />
            </View>
            <Text style={styles.dialogTitle}>{dialog?.title}</Text>
            <Text style={styles.dialogMessage}>{dialog?.message}</Text>

            <View
              style={[
                styles.buttonRow,
                dialogActions.length === 1 && { justifyContent: 'center' },
              ]}
            >
              {dialogActions.map((action, idx) => {
                const isCancel = action.style === 'cancel';
                const isDestructive = action.style === 'destructive';
                return (
                  <TouchableOpacity
                    key={`${action.label}-${idx}`}
                    activeOpacity={0.82}
                    style={[
                      styles.dialogBtn,
                      dialogActions.length > 1 && { flex: 1 },
                      isCancel && styles.btnCancel,
                      isDestructive && styles.btnDestructive,
                      !isCancel && !isDestructive && styles.btnPrimary,
                    ]}
                    onPress={() => {
                      closeDialog();
                      if (action.onPress) {
                        setTimeout(() => void action.onPress?.(), 60);
                      }
                    }}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        isCancel && styles.btnCancelText,
                        (isDestructive || !isCancel) && styles.btnLightText,
                      ]}
                    >
                      {action.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>

      {/* Custom Floating Toast Notification */}
      {toast && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.toastWrap,
            {
              top: Math.max(insets.top + 10, 18),
              opacity: toastOpacity,
              transform: [{ translateY: toastY }],
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={dismissToast}
            style={[styles.toastCard, { borderColor: toastTone.fg }]}
          >
            <View style={[styles.toastIcon, { backgroundColor: toastTone.bg }]}>
              <Ionicons
                name={VARIANT_META[toastVariant].icon}
                size={18}
                color={toastTone.fg}
              />
            </View>
            <Text style={styles.toastText} numberOfLines={2}>
              {toast.message}
            </Text>
            <Ionicons name="close" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </Animated.View>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used inside FeedbackProvider');
  }
  return ctx;
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.backdrop,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    backdropPress: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    dialogCard: {
      width: '100%',
      maxWidth: 340,
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      padding: spacing.xl,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.25,
      shadowRadius: 24,
      elevation: 14,
    },
    iconBadge: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    dialogTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
      textAlign: 'center',
    },
    dialogMessage: {
      fontSize: 14,
      lineHeight: 20,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.xs + 2,
      marginBottom: spacing.xl,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      width: '100%',
    },
    dialogBtn: {
      minWidth: 110,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnPrimary: {
      backgroundColor: colors.primary,
    },
    btnDestructive: {
      backgroundColor: colors.debit,
    },
    btnCancel: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    btnText: {
      fontSize: 14,
      fontWeight: '700',
    },
    btnLightText: {
      color: '#FFFFFF',
    },
    btnCancelText: {
      color: colors.text,
    },
    toastWrap: {
      position: 'absolute',
      left: spacing.lg,
      right: spacing.lg,
      zIndex: 1200,
      alignItems: 'center',
    },
    toastCard: {
      width: '100%',
      maxWidth: 420,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      paddingVertical: spacing.sm + 3,
      paddingHorizontal: spacing.md,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.16,
      shadowRadius: 12,
      elevation: 10,
    },
    toastIcon: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
    },
    toastText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
      lineHeight: 18,
    },
  });
