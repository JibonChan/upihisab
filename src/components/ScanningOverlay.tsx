import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/AppContext';
import { radius, spacing } from '../theme';

interface ScanningOverlayProps {
  title?: string;
  subtitle?: string;
  stepLabel?: string;
}

/** Duration of one complete laser sweep cycle (down + back up). Two cycles = 2200ms. */
export const SCAN_CYCLE_MS = 1100;
export const MIN_SCAN_ANIMATION_MS = SCAN_CYCLE_MS * 2;

/**
 * Smooth 60fps native-driver loading animation shown during on-device OCR scanning
 * and expense extraction. Runs at least 2 complete sweep cycles so the user clearly
 * sees live feedback.
 */
export function ScanningOverlay({
  title = 'Scanning screenshot...',
  subtitle = 'Running on-device ML Kit OCR',
  stepLabel,
}: ScanningOverlayProps) {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const scanLine = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: SCAN_CYCLE_MS,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: SCAN_CYCLE_MS,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const scanAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLine, {
          toValue: 1,
          duration: SCAN_CYCLE_MS / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanLine, {
          toValue: 0,
          duration: SCAN_CYCLE_MS / 2,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay(Math.max(0, 600 - delay)),
        ])
      );

    pulseAnim.start();
    scanAnim.start();
    const d1 = makeDotLoop(dot1, 0);
    const d2 = makeDotLoop(dot2, 200);
    const d3 = makeDotLoop(dot3, 400);
    d1.start();
    d2.start();
    d3.start();

    return () => {
      pulseAnim.stop();
      scanAnim.stop();
      d1.stop();
      d2.stop();
      d3.stop();
    };
  }, [pulse, scanLine, dot1, dot2, dot3]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.35],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });
  const beamTranslateY = scanLine.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 56],
  });

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.primaryLight },
      ]}
    >
      <View style={styles.visualWrap}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              backgroundColor: colors.primaryLight,
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <View
          style={[
            styles.receiptBox,
            { backgroundColor: colors.bg, borderColor: colors.primary },
          ]}
        >
          <View style={[styles.skeletonLineWide, { backgroundColor: colors.borderStrong }]} />
          <View style={[styles.skeletonLineMid, { backgroundColor: colors.border }]} />
          <View style={[styles.skeletonLineShort, { backgroundColor: colors.border }]} />
          <View style={[styles.skeletonLineWide, { backgroundColor: colors.borderStrong }]} />
          <Animated.View
            style={[
              styles.scanBeam,
              {
                backgroundColor: colors.primary,
                shadowColor: colors.primary,
                transform: [{ translateY: beamTranslateY }],
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.badgeIcon,
            { backgroundColor: colors.primary, borderColor: colors.surface },
          ]}
        >
          <Ionicons name="scan" size={14} color={colors.inverse} />
        </View>
      </View>

      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>

      {stepLabel ? (
        <View
          style={[
            styles.stepPill,
            { backgroundColor: colors.primarySoft, borderColor: colors.primaryLight },
          ]}
        >
          <Text style={[styles.stepText, { color: colors.primaryDark }]}>{stepLabel}</Text>
        </View>
      ) : null}

      <View style={styles.dotsRow}>
        {[dot1, dot2, dot3].map((dot, idx) => (
          <Animated.View
            key={idx}
            style={[styles.dot, { backgroundColor: colors.primary, opacity: dot }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  visualWrap: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  pulseRing: {
    position: 'absolute',
    width: 76,
    height: 76,
    borderRadius: 38,
  },
  receiptBox: {
    width: 58,
    height: 68,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: 8,
    paddingVertical: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  skeletonLineWide: {
    height: 5,
    borderRadius: 3,
    width: '92%',
  },
  skeletonLineMid: {
    height: 5,
    borderRadius: 3,
    width: '72%',
  },
  skeletonLineShort: {
    height: 5,
    borderRadius: 3,
    width: '50%',
  },
  scanBeam: {
    position: 'absolute',
    left: 2,
    right: 2,
    top: 4,
    height: 3,
    borderRadius: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 4,
    elevation: 4,
  },
  badgeIcon: {
    position: 'absolute',
    bottom: 6,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  stepPill: {
    marginTop: spacing.md,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderWidth: 1,
  },
  stepText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.md,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
