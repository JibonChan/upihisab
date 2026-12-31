import React, { useEffect, useRef } from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

interface FadeSlideInProps {
  children: React.ReactNode;
  style?: ViewStyle;
  delay?: number;
}

/**
 * Subtle native-driver entrance animation triggered smoothly whenever a screen gains focus.
 */
export function ScreenFadeIn({ children, style, delay = 0 }: FadeSlideInProps) {
  const isFocused = useIsFocused();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    if (isFocused) {
      opacity.setValue(0.35);
      translateY.setValue(8);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 260,
          delay,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          delay,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isFocused, delay, opacity, translateY]);

  return (
    <Animated.View style={[{ flex: 1 }, style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
