import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Progress bar whose fill animates smoothly between values.
 * When `indeterminate` is true it shows a sliding segment (work in progress,
 * used before the first progress event arrives).
 */
export default function AnimatedProgressBar({
  progress = 0,
  color = '#8B5CF6',
  trackColor = 'rgba(255,255,255,0.08)',
  height = 8,
  style,
  indeterminate = false,
}) {
  const clamped = Math.min(100, Math.max(0, Number(progress) || 0));
  const value = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    if (indeterminate) return;
    Animated.timing(value, {
      toValue: clamped,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clamped, indeterminate]);

  useEffect(() => {
    if (!indeterminate) {
      slide.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.timing(slide, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [indeterminate, slide]);

  const width = value.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  const segmentWidth = Math.max(40, trackWidth * 0.35);
  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-segmentWidth, trackWidth || 300],
  });

  return (
    <View
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: trackColor, height, borderRadius: height / 2 }, style]}
    >
      {indeterminate ? (
        <Animated.View
          style={[
            styles.segment,
            {
              width: segmentWidth,
              backgroundColor: color,
              borderRadius: height / 2,
              opacity: 0.75,
              transform: [{ translateX }],
            },
          ]}
        />
      ) : (
        <Animated.View
          style={[styles.fill, { width, backgroundColor: color, borderRadius: height / 2 }]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
  fill: { height: '100%' },
  segment: { position: 'absolute', top: 0, bottom: 0 },
});
