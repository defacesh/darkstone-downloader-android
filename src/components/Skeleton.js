import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { theme } from '../theme/theme';

/**
 * Pulsing placeholder block used while metadata is resolving.
 */
export default function Skeleton({ width = 120, height = 12, style }) {
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.75,
          duration: 720,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 720,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: height / 2,
          backgroundColor: theme.colors.border,
          opacity,
        },
        style,
      ]}
    />
  );
}
