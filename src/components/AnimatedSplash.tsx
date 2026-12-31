import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme';

interface AnimatedSplashProps {
  isDark: boolean;
  onFinish: () => void;
}

/**
 * Animated startup splash screen displaying the SnapSpend emblem.
 *
 * NOTE: Replace the emblem view inside `logoBadge` with `<Image source={require('../../assets/logo.png')} />`
 * once you upload the custom logo asset from your "Brainstorming logo ideas" chat.
 */
export function AnimatedSplash({ isDark, onFinish }: AnimatedSplashProps) {
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const cornerScale = useRef(new Animated.Value(0.65)).current;
  const cornerOpacity = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(0.4)).current;
  const sheenX = useRef(new Animated.Value(-1)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(16)).current;
  const ringScale = useRef(new Animated.Value(0.85)).current;
  const ringOpacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const intro = Animated.sequence([
      Animated.parallel([
        Animated.timing(cornerOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(cornerScale, {
          toValue: 1,
          friction: 6,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.spring(badgeScale, {
          toValue: 1,
          friction: 5,
          tension: 85,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(sheenX, {
          toValue: 1.4,
          duration: 650,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 1.55,
          duration: 750,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 750,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(textTranslateY, {
          toValue: 0,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(450),
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 380,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    intro.start(({ finished }) => {
      if (finished) onFinish();
    });

    return () => {
      intro.stop();
    };
  }, [
    badgeScale,
    containerOpacity,
    cornerOpacity,
    cornerScale,
    onFinish,
    ringOpacity,
    ringScale,
    sheenX,
    textOpacity,
    textTranslateY,
  ]);

  const sheenTranslate = sheenX.interpolate({
    inputRange: [-1, 1.4],
    outputRange: [-110, 140],
  });

  const bgColor = isDark ? '#07131A' : '#0F766E';
  const badgeBg = isDark ? '#0F766E' : '#FFFFFF';
  const glyphColor = isDark ? '#FFFFFF' : '#0F766E';
  const cornerColor = isDark ? '#2DD4BF' : 'rgba(255,255,255,0.85)';

  return (
    <Animated.View
      style={[
        styles.overlay,
        { backgroundColor: bgColor, opacity: containerOpacity },
      ]}
      pointerEvents="auto"
    >
      <View style={styles.emblemStage}>
        {/* Expanding ambient ring */}
        <Animated.View
          style={[
            styles.ambientRing,
            {
              borderColor: isDark ? '#2DD4BF' : 'rgba(255,255,255,0.45)',
              transform: [{ scale: ringScale }],
              opacity: ringOpacity,
            },
          ]}
        />

        {/* Animated viewfinder corners */}
        <Animated.View
          style={[
            styles.viewfinder,
            { opacity: cornerOpacity, transform: [{ scale: cornerScale }] },
          ]}
        >
          <View style={[styles.corner, styles.tl, { borderColor: cornerColor }]} />
          <View style={[styles.corner, styles.tr, { borderColor: cornerColor }]} />
          <View style={[styles.corner, styles.bl, { borderColor: cornerColor }]} />
          <View style={[styles.corner, styles.br, { borderColor: cornerColor }]} />
        </Animated.View>

        {/* Central brand badge with light sheen */}
        <Animated.View
          style={[
            styles.logoBadge,
            { backgroundColor: badgeBg, transform: [{ scale: badgeScale }] },
          ]}
        >
          <Text style={[styles.rupeeGlyph, { color: glyphColor }]}>₹</Text>
          <View style={styles.sparkAccent}>
            <Ionicons name="scan" size={14} color={isDark ? '#CCFBF1' : '#FFFFFF'} />
          </View>
          <Animated.View
            style={[
              styles.sheenBar,
              {
                transform: [{ translateX: sheenTranslate }, { rotate: '22deg' }],
              },
            ]}
          />
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.wordmarkWrap,
          { opacity: textOpacity, transform: [{ translateY: textTranslateY }] },
        ]}
      >
        <Text style={styles.brandName}>SnapSpend</Text>
        <Text style={styles.tagline}>Smart UPI Expense Tracker</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemStage: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
  },
  viewfinder: {
    position: 'absolute',
    width: 116,
    height: 116,
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
  },
  tl: {
    top: 0,
    left: 0,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 10,
  },
  tr: {
    top: 0,
    right: 0,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 10,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 10,
  },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 10,
  },
  logoBadge: {
    width: 82,
    height: 82,
    borderRadius: radius.xl + 4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
  },
  rupeeGlyph: {
    fontSize: 44,
    fontWeight: '900',
    includeFontPadding: false,
  },
  sparkAccent: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#14B8A6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheenBar: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    width: 28,
    backgroundColor: 'rgba(255,255,255,0.42)',
  },
  wordmarkWrap: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  brandName: {
    fontSize: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 4,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
});
