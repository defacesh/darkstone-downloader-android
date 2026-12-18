import { useRef } from 'react';
import { Animated } from 'react-native';

/**
 * Returns an animated scale value plus press handlers.
 * Usage: <Animated.View style={{ transform: [{ scale }] }}>...
 */
export default function usePressScale(toValue = 0.95) {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      friction: 7,
      tension: 320,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      friction: 7,
      tension: 320,
    }).start();
  };

  return { scale, onPressIn, onPressOut };
}
