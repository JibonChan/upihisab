import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';

interface ScanningOverlayProps {
  title?: string;
  subtitle?: string;
  stepLabel?: string;
}

/**
 * Smooth 60fps native-driver loading animation shown during on-device OCR scanning
 * and expense extraction so the user always sees live progress.
 */
export function ScanningOverlay({
  title = 'Scanning screenshot...',
  subtitle = 'Running on-device ML Kit OCR',
  stepLabel,
}: ScanningOverlayProps) {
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
          duration: 1100,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const scanAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLine, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanLine, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const makeDotLoop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 350, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.3, duration: 350, useNativeDriver: true }),
          Animated.delay(Math.max(0, 700 - delay)),
        ])
      );

    pulseAnim.start();
    scanAnim.start();
    const d1 = makeDotLoop(dot1, 0);
    const d2 = makeDotLoop(dot2, 220);
    const d3 = makeDotLoop(dot3, 440);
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
    outputRange: [0.95, 1.32],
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
    <View style={styles.card}>
      <View style={styles.visualWrap}>
        <Animated.View
          style={[
            styles.pulseRing,
            {
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />
        <View style={styles.receiptBox}>
          <View style={styles.skeletonLineWide} />
          <View style={styles.skeletonLineMid} />
          <View style={styles.skeletonLineShort} />
          <View style={styles.skeletonLineWide} />
          <Animated.View
            style={[
              styles.scanBeam,
              {
                transform: [{ translateY: beamTranslateY }],
              },
            ]}
          />
        </View>
        <View style={styles.badgeIcon}>
          <Ionicons name="scan" size={14} color={colors.inverse} />
        </View>
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      {stepLabel ? (
        <View style={styles.stepPill}>
          <Text style={styles.stepText}>{stepLabel}</Text>
        </View>
      ) : null}

      <View style={styles.dotsRow}>
        {[dot1, dot2, dot3].map((dot, idx) => (
          <Animated.View key={idx} style={[styles.dot, { opacity: dot }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryLight,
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
    backgroundColor: colors.primaryLight,
  },
  receiptBox: {
    width: 58,
    height: 68,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 10,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  skeletonLineWide: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
    width: '92%',
  },
  skeletonLineMid: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    width: '72%',
  },
  skeletonLineShort: {
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
    width: '50%',
  },
  scanBeam: {
    position: 'absolute',
    left: 2,
    right: 2,
    top: 4,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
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
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
  stepPill: {
    marginTop: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  stepText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primaryDark,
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
    backgroundColor: colors.primary,
  },
});
